import crypto from 'crypto';
import path from 'path';
import { env } from '../config/env.js';
import { execute, query, queryOne, withTransaction } from '../db/pool.js';
import { DocumentVerificationStatus } from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';
import { normalizeTimestamp } from '../utils/date.js';
import {
  deleteStoredObject,
  getStoredObject,
  logOrphanedStorageObject,
  putStoredObject,
} from './storageService.js';

export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

type CanonicalDocKind = 'pdf' | 'jpeg' | 'png' | 'webp';

interface VerifiedDocumentFormat {
  kind: CanonicalDocKind;
  contentType: string;
  ext: string;
}

const MIME_TO_KIND: Record<string, CanonicalDocKind> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpeg',
  'image/jpg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const EXT_TO_KIND: Record<string, CanonicalDocKind> = {
  '.pdf': 'pdf',
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
  '.png': 'png',
  '.webp': 'webp',
};

const CANONICAL_FORMAT: Record<CanonicalDocKind, VerifiedDocumentFormat> = {
  pdf: { kind: 'pdf', contentType: 'application/pdf', ext: 'pdf' },
  jpeg: { kind: 'jpeg', contentType: 'image/jpeg', ext: 'jpg' },
  png: { kind: 'png', contentType: 'image/png', ext: 'png' },
  webp: { kind: 'webp', contentType: 'image/webp', ext: 'webp' },
};

const ALLOWED_DOC_TYPES = new Set(['ID_PROOF', 'AGREEMENT']);

/**
 * Inspects actual file bytes (magic numbers) to identify supported KYC document formats.
 * Returns null if the buffer is empty, truncated, malformed, or an unsupported format.
 */
export function detectDocumentKindFromBytes(buf: Buffer): CanonicalDocKind | null {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return null;

  // PDF: "%PDF-1.x" or "%PDF-2.x"
  if (
    buf.length >= 8 &&
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    const header = buf.subarray(0, 8).toString('ascii');
    if (/^%PDF-[12]\.\d/.test(header)) {
      return 'pdf';
    }
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A (minimum valid PNG with signature + IHDR >= 24 bytes)
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }

  // JPEG: FF D8 FF followed by a valid marker byte (>= C0)
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff && buf[3] >= 0xc0) {
    return 'jpeg';
  }

  // WEBP: "RIFF" <4-byte size> "WEBP"
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'webp';
  }

  return null;
}

/**
 * Validates that the file's declared MIME type, filename extension (if present),
 * and actual binary magic bytes all agree on an allowed KYC document type.
 */
export function validateKycDocumentFile(
  file: Express.Multer.File | undefined
): VerifiedDocumentFormat {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0 || file.size === 0) {
    throw ApiError.badRequest('Please select a valid non-empty file to upload.');
  }

  if (file.size > MAX_FILE_SIZE || file.buffer.length > MAX_FILE_SIZE) {
    throw ApiError.payloadTooLarge('File is too large. Maximum allowed size is 5 MB.');
  }

  const declaredMime = (file.mimetype ?? '').trim().toLowerCase();
  const mimeKind = MIME_TO_KIND[declaredMime];
  if (!mimeKind) {
    throw ApiError.badRequest('Only images (JPG, PNG, WEBP) and PDF files are allowed.');
  }

  const baseName = path.basename(file.originalname || '');
  const ext = path.extname(baseName).toLowerCase();
  if (ext) {
    const extKind = EXT_TO_KIND[ext];
    if (!extKind) {
      throw ApiError.badRequest('Unsupported file extension. Only JPG, PNG, WEBP, and PDF files are allowed.');
    }
    if (extKind !== mimeKind) {
      throw ApiError.badRequest('File extension does not match the declared file type.');
    }
  }

  const detectedKind = detectDocumentKindFromBytes(file.buffer);
  if (!detectedKind) {
    throw ApiError.badRequest('Uploaded file is malformed or not a supported JPG, PNG, WEBP, or PDF document.');
  }

  if (detectedKind !== mimeKind) {
    throw ApiError.badRequest('Uploaded file content does not match its declared file type.');
  }

  return CANONICAL_FORMAT[detectedKind];
}

function sanitizeDisplayFileName(originalName: string | undefined, fallbackExt: string, docType: string): string {
  const base = path
    .basename(originalName || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
  if (!base) {
    return `${docType.toLowerCase()}.${fallbackExt}`;
  }
  return base.slice(0, 255);
}

export interface DocumentDto {
  id: number;
  residentId: number;
  docType: string;
  fileName: string;
  contentType: string;
  fileSize: number;
  createdAt: string | null;
}

export interface LoadedFile {
  fileName: string;
  contentType: string;
  bytes: Buffer;
}

export async function listDocuments(tenantId: number, residentId: number): Promise<DocumentDto[]> {
  const resident = await queryOne<{ id: number }>(
    'SELECT id FROM residents WHERE id = ? AND owner_id = ?',
    [residentId, tenantId]
  );
  if (!resident) throw ApiError.notFound('Resident not found');

  const rows = await query<{
    id: number;
    resident_id: number;
    doc_type: string;
    file_name: string;
    content_type: string;
    file_size: number;
    created_at: Date | string;
  }>(
    'SELECT id, resident_id, doc_type, file_name, content_type, file_size, created_at FROM resident_documents WHERE resident_id = ? ORDER BY created_at DESC',
    [residentId]
  );

  return rows.map((d) => ({
    id: Number(d.id),
    residentId: Number(d.resident_id),
    docType: d.doc_type,
    fileName: d.file_name,
    contentType: d.content_type,
    fileSize: Number(d.file_size),
    createdAt: normalizeTimestamp(d.created_at),
  }));
}

export async function uploadDocument(
  tenantId: number,
  residentId: number,
  docType: string,
  file: Express.Multer.File | undefined
): Promise<DocumentDto> {
  const upperType = (docType ?? '').toUpperCase();
  if (!ALLOWED_DOC_TYPES.has(upperType)) {
    throw ApiError.badRequest('Document type must be ID_PROOF or AGREEMENT.');
  }

  const verified = validateKycDocumentFile(file);
  const uploadedFile = file!;
  const byteLength = uploadedFile.buffer.length;

  return withTransaction(async (conn) => {
    const resident = await queryOne<{
      id: number;
      document_verification_status: DocumentVerificationStatus;
    }>(
      'SELECT id, document_verification_status FROM residents WHERE id = ? AND owner_id = ?',
      [residentId, tenantId],
      conn
    );
    if (!resident) throw ApiError.notFound('Resident not found');

    // Purely server-controlled, tenant-scoped object key (never incorporates client filename)
    const uniqueId = crypto.randomUUID().replace(/-/g, '');
    const storedName = `res-${residentId}-${upperType.toLowerCase()}-${Date.now()}-${uniqueId}.${verified.ext}`;
    const objectKey = `tenants/${tenantId}/residents/${residentId}/${storedName}`;

    const storageRef = await putStoredObject({
      key: objectKey,
      localBaseDir: env.uploadsDir,
      buffer: uploadedFile.buffer,
      contentType: verified.contentType,
    });

    const displayName = sanitizeDisplayFileName(uploadedFile.originalname, verified.ext, upperType);

    try {
      const res = await execute(
        `INSERT INTO resident_documents (resident_id, doc_type, file_name, content_type, file_size, storage_path)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [residentId, upperType, displayName, verified.contentType, byteLength, storageRef],
        conn
      );

      if (
        upperType === 'ID_PROOF' &&
        resident.document_verification_status === DocumentVerificationStatus.PENDING
      ) {
        await execute(
          'UPDATE residents SET document_verification_status = ? WHERE id = ?',
          [DocumentVerificationStatus.SUBMITTED, residentId],
          conn
        );
      }

      const row = await queryOne<{
        id: number;
        resident_id: number;
        doc_type: string;
        file_name: string;
        content_type: string;
        file_size: number;
        created_at: Date | string;
      }>('SELECT * FROM resident_documents WHERE id = ?', [res.insertId], conn);

      return {
        id: Number(row!.id),
        residentId: Number(row!.resident_id),
        docType: row!.doc_type,
        fileName: row!.file_name,
        contentType: row!.content_type,
        fileSize: Number(row!.file_size),
        createdAt: normalizeTimestamp(row!.created_at),
      };
    } catch (dbErr) {
      try {
        await deleteStoredObject(storageRef, { tenantId });
      } catch {
        logOrphanedStorageObject(storageRef, tenantId, 'document_db_write_rollback_cleanup_failed');
      }
      throw dbErr;
    }
  });
}

export async function loadDocumentFile(tenantId: number, docId: number): Promise<LoadedFile> {
  const doc = await queryOne<{
    file_name: string;
    content_type: string;
    storage_path: string;
  }>(
    `SELECT d.file_name, d.content_type, d.storage_path
     FROM resident_documents d
     JOIN residents r ON d.resident_id = r.id
     WHERE d.id = ? AND r.owner_id = ?`,
    [docId, tenantId]
  );

  if (!doc) throw ApiError.notFound('Document not found');

  const bytes = await getStoredObject(doc.storage_path, { tenantId });
  if (!bytes) {
    throw ApiError.notFound('Stored document file is missing on server.');
  }

  return {
    fileName: doc.file_name,
    contentType: doc.content_type,
    bytes,
  };
}
