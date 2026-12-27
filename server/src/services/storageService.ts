import fs from 'fs';
import path from 'path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { env } from '../config/env.js';

export const S3_REF_PREFIX = 's3://';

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

let s3ClientInstance: S3Client | null = null;

function getS3Client(): S3Client {
  if (!s3ClientInstance) {
    s3ClientInstance = new S3Client({
      region: env.storage.s3Region || 'auto',
      endpoint: env.storage.s3Endpoint,
      forcePathStyle: env.storage.s3ForcePathStyle,
      credentials: {
        accessKeyId: env.storage.s3AccessKeyId,
        secretAccessKey: env.storage.s3SecretAccessKey,
      },
    });
  }
  return s3ClientInstance;
}

export function isS3StorageRef(storageRef: string | null | undefined): boolean {
  return Boolean(storageRef && storageRef.startsWith(S3_REF_PREFIX));
}

export function extractS3Key(storageRef: string): string {
  return storageRef.slice(S3_REF_PREFIX.length).replace(/^\/+/, '');
}

/**
 * Stores a file either in an S3-compatible bucket (Railway Buckets) or local disk,
 * returning an opaque storage reference suitable for MySQL VARCHAR(500) storage_path columns.
 */
export async function putStoredObject(params: PutObjectParams): Promise<string> {
  const cleanKey = params.key.replace(/^\/+/, '').replace(/\.\./g, '_');

  if (env.storage.driver === 's3') {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: env.storage.s3Bucket,
        Key: cleanKey,
        Body: params.buffer,
        ContentType: params.contentType,
      })
    );
    return `${S3_REF_PREFIX}${cleanKey}`;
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
export async function getStoredObject(storageRef: string | null | undefined): Promise<Buffer | null> {
  if (!storageRef) return null;

  if (isS3StorageRef(storageRef)) {
    const key = extractS3Key(storageRef);
    const client = getS3Client();
    try {
      const response = await client.send(
        new GetObjectCommand({
          Bucket: env.storage.s3Bucket,
          Key: key,
        })
      );
      if (!response.Body) return null;
      const bytes = await response.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (err: unknown) {
      const code = (err as { name?: string; Code?: string })?.name || (err as { Code?: string })?.Code;
      if (code === 'NoSuchKey' || code === 'NotFound') {
        return null;
      }
      throw err;
    }
  }

  if (!fs.existsSync(storageRef)) {
    return null;
  }
  return fs.readFileSync(storageRef);
}

/**
 * Best-effort deletion of a stored object from S3 or local disk.
 */
export async function deleteStoredObject(storageRef: string | null | undefined): Promise<void> {
  if (!storageRef) return;

  try {
    if (isS3StorageRef(storageRef)) {
      const key = extractS3Key(storageRef);
      const client = getS3Client();
      await client.send(
        new DeleteObjectCommand({
          Bucket: env.storage.s3Bucket,
          Key: key,
        })
      );
      return;
    }

    if (fs.existsSync(storageRef)) {
      fs.unlinkSync(storageRef);
    }
  } catch {
    // Best-effort cleanup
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
