import crypto from 'crypto';
import { env } from '../config/env.js';
import { execute, query, queryOne, withTransaction } from '../db/pool.js';
import { DocumentVerificationStatus } from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';
import { normalizeTimestamp } from '../utils/date.js';
import { getStoredObject, putStoredObject } from './storageService.js';

export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_CONTENT_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
const ALLOWED_DOC_TYPES = new Set(['ID_PROOF', 'AGREEMENT']);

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
  if (!file || file.size === 0) {
    throw ApiError.badRequest('Please select a file to upload.');
  }
  if (file.size > MAX_FILE_SIZE) {
    throw ApiError.badRequest('File is too large. Maximum allowed size is 5 MB.');
  }
  const contentType = (file.mimetype ?? '').toLowerCase();
  if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
    throw ApiError.badRequest('Only images (JPG, PNG, WEBP) and PDF files are allowed.');
  }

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

    const originalName = file.originalname || 'document';
    const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const uniqueSuffix = crypto.randomBytes(6).toString('hex');
    const storedName = `res-${residentId}-${upperType.toLowerCase()}-${Date.now()}-${uniqueSuffix}-${safeName}`;
    const objectKey = `tenants/${tenantId}/residents/${residentId}/${storedName}`;

    const storageRef = await putStoredObject({
      key: objectKey,
      localBaseDir: env.uploadsDir,
      buffer: file.buffer,
      contentType,
    });

    const res = await execute(
      `INSERT INTO resident_documents (resident_id, doc_type, file_name, content_type, file_size, storage_path)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [residentId, upperType, originalName, contentType, file.size, storageRef],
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

  const bytes = await getStoredObject(doc.storage_path);
  if (!bytes) {
    throw ApiError.notFound('Stored document file is missing on server.');
  }

  return {
    fileName: doc.file_name,
    contentType: doc.content_type,
    bytes,
  };
}
