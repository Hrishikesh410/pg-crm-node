import fs from 'fs';
import path from 'path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { env } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';

export const S3_REF_PREFIX = 's3://';
const TENANT_KEY_REGEX = /^tenants\/([1-9]\d*)\/[a-zA-Z0-9._/-]+$/;

export interface PutObjectParams {
  /** Logical tenant-scoped object key (e.g. tenants/10/branding/logo-123.png) */
  key: string;
  /** Local fallback base directory when STORAGE_DRIVER=local */
  localBaseDir: string;
  /** File bytes */
  buffer: Buffer;
  /** Validated MIME content type */
  contentType: string;
}

export interface StorageAccessOptions {
  /** When provided, enforces that S3 object keys belong to this tenant before access/deletion. */
  tenantId?: number;
}

/**
 * Orphaned-object cleanup requirements:
 *
 * Object storage (Railway Buckets / S3) and MySQL do not share distributed transactions.
 * While `uploadDocument` and `uploadTenantLogo` perform compensating `deleteStoredObject`
 * calls if a database write fails after `putStoredObject`, orphaned objects can still arise if:
 *   1. The Node.js process crashes or restarts between `PutObject` and MySQL commit.
 *   2. A compensating delete or previous-logo delete fails due to transient S3 unavailability.
 *
 * Production maintenance guideline:
 *   - Monitor structured logs for `event: "storage_orphan_detected"`.
 *   - Run a periodic offline/scheduled reconciliation job that lists keys under `tenants/`
 *     older than a safety grace window (e.g. 24 hours), compares them against
 *     `resident_documents.storage_path` and `tenant_branding.logo_storage_path`, and deletes
 *     unreferenced keys.
 */

let s3ClientInstance: S3Client | null = null;

function getS3Client(): S3Client {
  if (!s3ClientInstance) {
    s3ClientInstance = new S3Client({
      region: env.storage.s3Region || 'auto',
      endpoint: env.storage.s3Endpoint,
      forcePathStyle: env.storage.s3ForcePathStyle,
      maxAttempts: 3,
      credentials: {
        accessKeyId: env.storage.s3AccessKeyId,
        secretAccessKey: env.storage.s3SecretAccessKey,
      },
    });
  }
  return s3ClientInstance;
}

/** Test helper to reset cached S3 client between tests. */
export function _resetS3ClientForTest(client: S3Client | null = null): void {
  s3ClientInstance = client;
}

export function isS3StorageRef(storageRef: string | null | undefined): boolean {
  return Boolean(storageRef && storageRef.startsWith(S3_REF_PREFIX));
}

export function extractS3Key(storageRef: string): string {
  return storageRef.slice(S3_REF_PREFIX.length).replace(/^\/+/, '');
}

/**
 * Validates that an object key is strictly tenant-scoped (`tenants/<id>/...`)
 * and free of path traversal or control characters.
 */
export function validateTenantObjectKey(rawKey: string): string {
  const cleanKey = rawKey.replace(/^\/+/, '');
  if (
    !cleanKey ||
    cleanKey.includes('..') ||
    cleanKey.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(cleanKey) ||
    !TENANT_KEY_REGEX.test(cleanKey)
  ) {
    throw ApiError.badRequest('Invalid storage object key.');
  }
  return cleanKey;
}

/**
 * Enforces tenant ownership on S3 storage references (`s3://tenants/<tenantId>/...`).
 */
export function assertStorageRefBelongsToTenant(storageRef: string, tenantId: number): void {
  if (!isS3StorageRef(storageRef)) return;
  const key = extractS3Key(storageRef);
  const expectedPrefix = `tenants/${tenantId}/`;
  if (!key.startsWith(expectedPrefix) || key.includes('..')) {
    throw ApiError.forbidden('Access to the requested storage object is denied.');
  }
}

function extractErrorCode(err: unknown): string {
  if (!err || typeof err !== 'object') return 'UNKNOWN_ERROR';
  const e = err as { name?: string; Code?: string; code?: string };
  return e.Code || e.code || e.name || 'UNKNOWN_ERROR';
}

function logStorageEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: Record<string, string | number | boolean | undefined>
): void {
  const payload = JSON.stringify({
    timestamp: new Date().toISOString(),
    component: 'storage',
    event,
    ...meta,
  });
  if (level === 'error') {
    console.error(payload);
  } else if (level === 'warn') {
    console.warn(payload);
  } else {
    console.info(payload);
  }
}

export function logOrphanedStorageObject(
  storageRef: string,
  tenantId: number,
  reason: string
): void {
  logStorageEvent('warn', 'storage_orphan_detected', {
    driver: isS3StorageRef(storageRef) ? 's3' : 'local',
    tenantId,
    reason,
    objectScope: isS3StorageRef(storageRef)
      ? extractS3Key(storageRef).split('/').slice(0, 3).join('/')
      : 'local',
  });
}

function createTimeoutSignal(): AbortSignal {
  return AbortSignal.timeout(env.storage.s3TimeoutMs);
}

/**
 * Stores a private file either in an S3-compatible bucket (Railway Buckets) or local disk,
 * returning an opaque storage reference suitable for MySQL VARCHAR(500) storage_path columns.
 */
export async function putStoredObject(params: PutObjectParams): Promise<string> {
  const cleanKey = validateTenantObjectKey(params.key);
  const tenantId = Number(TENANT_KEY_REGEX.exec(cleanKey)?.[1]);

  if (env.storage.driver === 's3') {
    const client = getS3Client();
    try {
      await client.send(
        new PutObjectCommand({
          Bucket: env.storage.s3Bucket,
          Key: cleanKey,
          Body: params.buffer,
          ContentType: params.contentType,
          // Objects remain private (no public-read ACL)
        }),
        { abortSignal: createTimeoutSignal() }
      );
      logStorageEvent('info', 'storage_put_success', {
        driver: 's3',
        tenantId,
        contentType: params.contentType,
        byteLength: params.buffer.length,
      });
      return `${S3_REF_PREFIX}${cleanKey}`;
    } catch (err) {
      logStorageEvent('error', 'storage_put_error', {
        driver: 's3',
        tenantId,
        errorCode: extractErrorCode(err),
      });
      throw err;
    }
  }

  fs.mkdirSync(params.localBaseDir, { recursive: true });
  const localFileName = path.basename(cleanKey);
  const targetPath = path.resolve(params.localBaseDir, localFileName);
  fs.writeFileSync(targetPath, params.buffer);
  return targetPath;
}

/**
 * Retrieves file bytes from S3-compatible storage or local disk.
 * Returns null if the object does not exist.
 */
export async function getStoredObject(
  storageRef: string | null | undefined,
  options: StorageAccessOptions = {}
): Promise<Buffer | null> {
  if (!storageRef) return null;

  if (options.tenantId !== undefined) {
    assertStorageRefBelongsToTenant(storageRef, options.tenantId);
  }

  if (isS3StorageRef(storageRef)) {
    const key = validateTenantObjectKey(extractS3Key(storageRef));
    const client = getS3Client();
    try {
      const response = await client.send(
        new GetObjectCommand({
          Bucket: env.storage.s3Bucket,
          Key: key,
        }),
        { abortSignal: createTimeoutSignal() }
      );
      if (!response.Body) return null;
      const bytes = await response.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (err: unknown) {
      const code = extractErrorCode(err);
      if (code === 'NoSuchKey' || code === 'NotFound') {
        return null;
      }
      logStorageEvent('error', 'storage_get_error', {
        driver: 's3',
        tenantId: options.tenantId,
        errorCode: code,
      });
      throw err;
    }
  }

  if (!fs.existsSync(storageRef)) {
    return null;
  }
  return fs.readFileSync(storageRef);
}

/**
 * Deletes a stored object from S3 or local disk.
 * Treats missing objects (NoSuchKey / ENOENT) as idempotently deleted,
 * and propagates real deletion errors instead of silently succeeding.
 */
export async function deleteStoredObject(
  storageRef: string | null | undefined,
  options: StorageAccessOptions = {}
): Promise<void> {
  if (!storageRef) return;

  if (options.tenantId !== undefined) {
    assertStorageRefBelongsToTenant(storageRef, options.tenantId);
  }

  if (isS3StorageRef(storageRef)) {
    const key = validateTenantObjectKey(extractS3Key(storageRef));
    const client = getS3Client();
    try {
      await client.send(
        new DeleteObjectCommand({
          Bucket: env.storage.s3Bucket,
          Key: key,
        }),
        { abortSignal: createTimeoutSignal() }
      );
      logStorageEvent('info', 'storage_delete_success', {
        driver: 's3',
        tenantId: options.tenantId,
      });
      return;
    } catch (err: unknown) {
      const code = extractErrorCode(err);
      if (code === 'NoSuchKey' || code === 'NotFound') {
        return;
      }
      logStorageEvent('error', 'storage_delete_error', {
        driver: 's3',
        tenantId: options.tenantId,
        errorCode: code,
      });
      throw err;
    }
  }

  try {
    if (fs.existsSync(storageRef)) {
      fs.unlinkSync(storageRef);
    }
  } catch (err: unknown) {
    const code = extractErrorCode(err);
    if (code === 'ENOENT') return;
    logStorageEvent('error', 'storage_delete_error', {
      driver: 'local',
      tenantId: options.tenantId,
      errorCode: code,
    });
    throw err;
  }
}

/**
 * Fast synchronous availability check for DTO serialization.
 * S3 references are treated as available without issuing a network HEAD per request.
 */
export function isStoredObjectPresentSync(storageRef: string | null | undefined): boolean {
  if (!storageRef) return false;
  if (isS3StorageRef(storageRef)) return true;
  return fs.existsSync(storageRef);
}

export function sanitizeContentDispositionFileName(fileName: string): string {
  return (fileName || 'document')
    .replace(/[\r\n"\\]/g, '_')
    .replace(/[^\x20-\x7E]/g, '_')
    .slice(0, 180);
}
