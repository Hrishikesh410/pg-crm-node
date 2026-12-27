import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { S3Client } from '@aws-sdk/client-s3';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { buildEnv, env, validateProductionConfig } from '../config/env.js';
import {
  _resetS3ClientForTest,
  assertStorageRefBelongsToTenant,
  deleteStoredObject,
  getStoredObject,
  putStoredObject,
  validateTenantObjectKey,
} from './storageService.js';

describe('S3-compatible storage hardening for Railway Buckets', () => {
  const originalDriver = env.storage.driver;
  const originalBucket = env.storage.s3Bucket;
  const originalEndpoint = env.storage.s3Endpoint;
  const originalAccessKey = env.storage.s3AccessKeyId;
  const originalSecretKey = env.storage.s3SecretAccessKey;

  let mockSend: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    env.storage.driver = 's3';
    env.storage.s3Bucket = 'pg-crm-prod-bucket';
    env.storage.s3Endpoint = 'https://storage.railway.app';
    env.storage.s3AccessKeyId = 'AKIA_TEST_KEY';
    env.storage.s3SecretAccessKey = 'SUPER_SECRET_S3_KEY_DO_NOT_LOG';
    mockSend = vi.fn();
    _resetS3ClientForTest({ send: mockSend } as unknown as S3Client);
  });

  afterEach(() => {
    env.storage.driver = originalDriver;
    env.storage.s3Bucket = originalBucket;
    env.storage.s3Endpoint = originalEndpoint;
    env.storage.s3AccessKeyId = originalAccessKey;
    env.storage.s3SecretAccessKey = originalSecretKey;
    _resetS3ClientForTest(null);
    vi.restoreAllMocks();
  });

  it('validates STORAGE_DRIVER and S3_ENDPOINT https:// URL at production startup', () => {
    const baseProd = {
      NODE_ENV: 'production',
      SESSION_SECRET: 's'.repeat(48),
      SEED_ENABLED: 'false',
      MYSQLHOST: 'mysql.railway.internal',
      MYSQLDATABASE: 'railway',
      MYSQLUSER: 'root',
      MYSQLPASSWORD: 'StrongPassword!9876',
    };

    const invalidDriver = buildEnv({
      ...baseProd,
      STORAGE_DRIVER: 'gcs',
    });
    expect(() => validateProductionConfig(invalidDriver)).toThrow(/STORAGE_DRIVER/i);

    const insecureEndpoint = buildEnv({
      ...baseProd,
      STORAGE_DRIVER: 's3',
      S3_ENDPOINT: 'http://insecure.example.com',
      S3_BUCKET: 'pg-crm',
      S3_ACCESS_KEY_ID: 'key',
      S3_SECRET_ACCESS_KEY: 'secret',
    });
    expect(() => validateProductionConfig(insecureEndpoint)).toThrow(/S3_ENDPOINT.*https/i);

    const validS3 = buildEnv({
      ...baseProd,
      STORAGE_DRIVER: 's3',
      S3_ENDPOINT: 'https://storage.railway.app',
      S3_BUCKET: 'pg-crm',
      S3_ACCESS_KEY_ID: 'key',
      S3_SECRET_ACCESS_KEY: 'secret',
      S3_FORCE_PATH_STYLE: 'true',
    });
    expect(() => validateProductionConfig(validS3)).not.toThrow();
    expect(validS3.storage.s3ForcePathStyle).toBe(true);
  });

  it('enforces tenant-scoped object keys and rejects path traversal or unscoped keys', () => {
    expect(validateTenantObjectKey('tenants/10/residents/101/doc.pdf')).toBe(
      'tenants/10/residents/101/doc.pdf'
    );
    expect(() => validateTenantObjectKey('tenants/10/../20/doc.pdf')).toThrow(/Invalid storage object key/i);
    expect(() => validateTenantObjectKey('global/doc.pdf')).toThrow(/Invalid storage object key/i);
    expect(() => validateTenantObjectKey('tenants/0/doc.pdf')).toThrow(/Invalid storage object key/i);

    expect(() =>
      assertStorageRefBelongsToTenant('s3://tenants/10/residents/101/doc.pdf', 10)
    ).not.toThrow();
    expect(() =>
      assertStorageRefBelongsToTenant('s3://tenants/10/residents/101/doc.pdf', 20)
    ).toThrow(/denied/i);
  });

  it('uploads private objects with AbortSignal timeout and structured non-sensitive logs', async () => {
    mockSend.mockResolvedValueOnce({});
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    const secretContent = Buffer.from('SENSITIVE-AADHAAR-NUMBER-9999');
    const ref = await putStoredObject({
      key: 'tenants/10/residents/101/res-101-id_proof-123.pdf',
      localBaseDir: '/tmp/unused',
      buffer: secretContent,
      contentType: 'application/pdf',
    });

    expect(ref).toBe('s3://tenants/10/residents/101/res-101-id_proof-123.pdf');
    expect(mockSend).toHaveBeenCalledTimes(1);

    const [cmd, opts] = mockSend.mock.calls[0];
    expect(cmd).toBeInstanceOf(PutObjectCommand);
    expect(cmd.input.Bucket).toBe('pg-crm-prod-bucket');
    expect(cmd.input.Key).toBe('tenants/10/residents/101/res-101-id_proof-123.pdf');
    expect(cmd.input.ACL).toBeUndefined(); // private by default, never public-read
    expect(opts.abortSignal).toBeInstanceOf(AbortSignal);

    // Structured logs must never expose document contents or S3 credentials
    expect(infoSpy).toHaveBeenCalledTimes(1);
    const logged = String(infoSpy.mock.calls[0][0]);
    expect(logged).toContain('"event":"storage_put_success"');
    expect(logged).not.toContain('SENSITIVE-AADHAAR');
    expect(logged).not.toContain('SUPER_SECRET_S3_KEY');
  });

  it('enforces tenant authorization before S3 download and handles NoSuchKey vs real errors', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    // Cross-tenant download must be blocked before calling S3
    await expect(
      getStoredObject('s3://tenants/10/residents/101/doc.pdf', { tenantId: 20 })
    ).rejects.toMatchObject({ status: 403 });
    expect(mockSend).not.toHaveBeenCalled();

    // Missing object returns null
    mockSend.mockRejectedValueOnce(Object.assign(new Error('NoSuchKey'), { name: 'NoSuchKey' }));
    const missing = await getStoredObject('s3://tenants/10/residents/101/doc.pdf', { tenantId: 10 });
    expect(missing).toBeNull();

    // Valid download returns bytes
    mockSend.mockResolvedValueOnce({
      Body: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) },
    });
    const bytes = await getStoredObject('s3://tenants/10/residents/101/doc.pdf', { tenantId: 10 });
    expect(bytes).toEqual(Buffer.from([1, 2, 3]));
    expect(mockSend.mock.calls[1][0]).toBeInstanceOf(GetObjectCommand);
    expect(mockSend.mock.calls[1][1].abortSignal).toBeInstanceOf(AbortSignal);

    // Real S3 error is logged and propagated
    mockSend.mockRejectedValueOnce(Object.assign(new Error('Timeout'), { name: 'TimeoutError' }));
    await expect(
      getStoredObject('s3://tenants/10/residents/101/doc.pdf', { tenantId: 10 })
    ).rejects.toThrow(/Timeout/);
    expect(errSpy).toHaveBeenCalled();
  });

  it('enforces tenant authorization on delete and propagates deletion failures instead of silently succeeding', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    // Cross-tenant delete blocked before S3 call
    await expect(
      deleteStoredObject('s3://tenants/10/branding/logo.png', { tenantId: 20 })
    ).rejects.toMatchObject({ status: 403 });
    expect(mockSend).not.toHaveBeenCalled();

    // Real S3 delete failure MUST NOT be swallowed
    mockSend.mockRejectedValueOnce(Object.assign(new Error('AccessDenied'), { Code: 'AccessDenied' }));
    await expect(
      deleteStoredObject('s3://tenants/10/branding/logo.png', { tenantId: 10 })
    ).rejects.toThrow(/AccessDenied/);
    expect(errSpy).toHaveBeenCalled();

    // NoSuchKey is treated as idempotently deleted
    mockSend.mockRejectedValueOnce(Object.assign(new Error('NotFound'), { name: 'NoSuchKey' }));
    await expect(
      deleteStoredObject('s3://tenants/10/branding/logo.png', { tenantId: 10 })
    ).resolves.toBeUndefined();

    // Successful delete sends DeleteObjectCommand with AbortSignal
    mockSend.mockResolvedValueOnce({});
    await expect(
      deleteStoredObject('s3://tenants/10/branding/logo.png', { tenantId: 10 })
    ).resolves.toBeUndefined();
    expect(mockSend.mock.calls[2][0]).toBeInstanceOf(DeleteObjectCommand);
    expect(mockSend.mock.calls[2][1].abortSignal).toBeInstanceOf(AbortSignal);
    expect(infoSpy).toHaveBeenCalled();
  });
});
