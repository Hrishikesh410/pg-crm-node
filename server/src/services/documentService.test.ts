import express from 'express';
import request from 'supertest';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Request, Response } from 'express';
import { DocumentVerificationStatus } from '../models/enums.js';
import { errorHandler } from '../middleware/errorHandler.js';

interface MockResidentRow {
  id: number;
  owner_id: number;
  document_verification_status: DocumentVerificationStatus;
}

interface MockDocRow {
  id: number;
  resident_id: number;
  doc_type: string;
  file_name: string;
  content_type: string;
  file_size: number;
  storage_path: string;
  created_at: string;
}

const mockStore = vi.hoisted(() => {
  const residents: MockResidentRow[] = [];
  const docs: MockDocRow[] = [];
  const storedObjects = new Map<string, { buffer: Buffer; contentType: string }>();
  let nextDocId = 1;

  function reset() {
    residents.length = 0;
    residents.push(
      { id: 101, owner_id: 1, document_verification_status: DocumentVerificationStatus.PENDING },
      { id: 201, owner_id: 2, document_verification_status: DocumentVerificationStatus.PENDING }
    );
    docs.length = 0;
    storedObjects.clear();
    nextDocId = 1;
  }

  return {
    residents,
    docs,
    storedObjects,
    reset,
    nextId: () => nextDocId++,
  };
});

vi.mock('../db/pool.js', () => ({
  withTransaction: vi.fn(async (fn: (conn: unknown) => Promise<unknown>) => fn({})),
  queryOne: vi.fn(async (sql: string, params: unknown[] = []) => {
    const norm = sql.replace(/\s+/g, ' ').trim();
    if (norm.startsWith('SELECT id, document_verification_status FROM residents WHERE id = ? AND owner_id = ?')) {
      const [id, ownerId] = params as [number, number];
      return mockStore.residents.find((r) => r.id === Number(id) && r.owner_id === Number(ownerId)) ?? null;
    }
    if (norm.startsWith('SELECT id FROM residents WHERE id = ? AND owner_id = ?')) {
      const [id, ownerId] = params as [number, number];
      const r = mockStore.residents.find((res) => res.id === Number(id) && res.owner_id === Number(ownerId));
      return r ? { id: r.id } : null;
    }
    if (norm === 'SELECT * FROM resident_documents WHERE id = ?') {
      const [id] = params as [number];
      return mockStore.docs.find((d) => d.id === Number(id)) ?? null;
    }
    if (norm.includes('FROM resident_documents d JOIN residents r ON d.resident_id = r.id WHERE d.id = ? AND r.owner_id = ?')) {
      const [docId, ownerId] = params as [number, number];
      const doc = mockStore.docs.find((d) => d.id === Number(docId));
      if (!doc) return null;
      const res = mockStore.residents.find((r) => r.id === doc.resident_id && r.owner_id === Number(ownerId));
      if (!res) return null;
      return {
        file_name: doc.file_name,
        content_type: doc.content_type,
        storage_path: doc.storage_path,
      };
    }
    return null;
  }),
  query: vi.fn(async (sql: string, params: unknown[] = []) => {
    const norm = sql.replace(/\s+/g, ' ').trim();
    if (norm.includes('FROM resident_documents WHERE resident_id = ?')) {
      const [residentId] = params as [number];
      return mockStore.docs.filter((d) => d.resident_id === Number(residentId));
    }
    return [];
  }),
  execute: vi.fn(async (sql: string, params: unknown[] = []) => {
    const norm = sql.replace(/\s+/g, ' ').trim();
    if (norm.startsWith('INSERT INTO resident_documents')) {
      const [resident_id, doc_type, file_name, content_type, file_size, storage_path] = params as [
        number,
        string,
        string,
        string,
        number,
        string,
      ];
      const id = mockStore.nextId();
      mockStore.docs.push({
        id,
        resident_id,
        doc_type,
        file_name,
        content_type,
        file_size,
        storage_path,
        created_at: '2026-04-05T10:00:00.000Z',
      });
      return { insertId: id };
    }
    if (norm.startsWith('UPDATE residents SET document_verification_status = ?')) {
      const [status, residentId] = params as [DocumentVerificationStatus, number];
      const r = mockStore.residents.find((res) => res.id === Number(residentId));
      if (r) r.document_verification_status = status;
      return { insertId: 0 };
    }
    return { insertId: 0 };
  }),
}));

vi.mock('./storageService.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./storageService.js')>();
  return {
    ...actual,
    putStoredObject: vi.fn(async (params: { key: string; buffer: Buffer; contentType: string }) => {
      const ref = `s3://${params.key}`;
      mockStore.storedObjects.set(ref, { buffer: params.buffer, contentType: params.contentType });
      return ref;
    }),
    getStoredObject: vi.fn(async (ref: string) => {
      return mockStore.storedObjects.get(ref)?.buffer ?? null;
    }),
  };
});

import {
  listDocuments,
  loadDocumentFile,
  MAX_FILE_SIZE,
  uploadDocument,
} from './documentService.js';
import * as simpleOpsController from '../controllers/simpleOpsController.js';
import { simpleOpsRouter } from '../routes/simpleOpsRoutes.js';

function makeFile(overrides: Partial<Express.Multer.File> & { buffer: Buffer }): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname: 'document.pdf',
    encoding: '7bit',
    mimetype: 'application/pdf',
    size: overrides.buffer.length,
    destination: '',
    filename: '',
    path: '',
    stream: null as unknown as Express.Multer.File['stream'],
    ...overrides,
  };
}

const VALID_PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n', 'ascii');
const VALID_PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(24, 0x01),
]);
const VALID_JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const VALID_WEBP_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

describe('Resident KYC document upload & download security', () => {
  const TENANT_A = 1;
  const TENANT_B = 2;

  beforeEach(() => {
    mockStore.reset();
    vi.clearAllMocks();
  });

  it('accepts a valid PDF and stores it under a tenant-scoped server-controlled key without client filename', async () => {
    const file = makeFile({
      originalname: '../../secret-aadhaar-1234.pdf',
      mimetype: 'application/pdf',
      buffer: VALID_PDF_BYTES,
    });

    const dto = await uploadDocument(TENANT_A, 101, 'ID_PROOF', file);

    expect(dto.docType).toBe('ID_PROOF');
    expect(dto.contentType).toBe('application/pdf');
    expect(dto.fileSize).toBe(VALID_PDF_BYTES.length);

    // Stored object key must be tenant-scoped and NEVER contain the client filename
    const storedRef = mockStore.docs[0].storage_path;
    expect(storedRef).toMatch(/^s3:\/\/tenants\/1\/residents\/101\/res-101-id_proof-\d+-[a-f0-9]+\.pdf$/);
    expect(storedRef).not.toContain('secret-aadhaar');
    expect(storedRef).not.toContain('..');

    // Resident verification status transitions from PENDING to SUBMITTED
    expect(mockStore.residents.find((r) => r.id === 101)?.document_verification_status).toBe(
      DocumentVerificationStatus.SUBMITTED
    );
  });

  it('accepts valid PNG, JPEG (including image/jpg), and WEBP documents', async () => {
    const pngDto = await uploadDocument(
      TENANT_A,
      101,
      'ID_PROOF',
      makeFile({ originalname: 'id.png', mimetype: 'image/png', buffer: VALID_PNG_BYTES })
    );
    expect(pngDto.contentType).toBe('image/png');

    const jpgDto = await uploadDocument(
      TENANT_A,
      101,
      'AGREEMENT',
      makeFile({ originalname: 'page1.jpeg', mimetype: 'image/jpg', buffer: VALID_JPEG_BYTES })
    );
    expect(jpgDto.contentType).toBe('image/jpeg');

    const webpDto = await uploadDocument(
      TENANT_A,
      101,
      'ID_PROOF',
      makeFile({ originalname: 'scan.webp', mimetype: 'image/webp', buffer: VALID_WEBP_BYTES })
    );
    expect(webpDto.contentType).toBe('image/webp');
    expect(mockStore.docs).toHaveLength(3);
  });

  it('rejects a fake PDF with incorrect magic bytes and rejects empty/malformed files', async () => {
    const fakePdf = makeFile({
      originalname: 'fake.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('<html><script>alert(1)</script></html>', 'utf-8'),
    });
    await expect(uploadDocument(TENANT_A, 101, 'ID_PROOF', fakePdf)).rejects.toMatchObject({
      status: 400,
    });

    const truncatedPdf = makeFile({
      originalname: 'broken.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('%PDF-', 'ascii'),
    });
    await expect(uploadDocument(TENANT_A, 101, 'ID_PROOF', truncatedPdf)).rejects.toMatchObject({
      status: 400,
    });

    const emptyFile = makeFile({
      originalname: 'empty.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.alloc(0),
    });
    await expect(uploadDocument(TENANT_A, 101, 'ID_PROOF', emptyFile)).rejects.toMatchObject({
      status: 400,
    });

    expect(mockStore.storedObjects.size).toBe(0);
  });

  it('rejects MIME spoofing and extension/content mismatches with HTTP 400', async () => {
    // PNG bytes claiming to be PDF
    await expect(
      uploadDocument(
        TENANT_A,
        101,
        'ID_PROOF',
        makeFile({ originalname: 'spoof.pdf', mimetype: 'application/pdf', buffer: VALID_PNG_BYTES })
      )
    ).rejects.toMatchObject({ status: 400 });

    // JPEG bytes with .png extension claiming image/jpeg
    await expect(
      uploadDocument(
        TENANT_A,
        101,
        'ID_PROOF',
        makeFile({ originalname: 'mismatch.png', mimetype: 'image/jpeg', buffer: VALID_JPEG_BYTES })
      )
    ).rejects.toMatchObject({ status: 400 });

    // Valid PDF bytes with disallowed .html extension
    await expect(
      uploadDocument(
        TENANT_A,
        101,
        'ID_PROOF',
        makeFile({ originalname: 'evil.html', mimetype: 'application/pdf', buffer: VALID_PDF_BYTES })
      )
    ).rejects.toMatchObject({ status: 400 });

    expect(mockStore.storedObjects.size).toBe(0);
  });

  it('rejects oversized uploads (> 5 MB) with HTTP 413 in both service and Multer route', async () => {
    const oversizedBuf = Buffer.concat([VALID_PDF_BYTES, Buffer.alloc(MAX_FILE_SIZE + 1024)]);

    await expect(
      uploadDocument(
        TENANT_A,
        101,
        'ID_PROOF',
        makeFile({ originalname: 'huge.pdf', mimetype: 'application/pdf', buffer: oversizedBuf })
      )
    ).rejects.toMatchObject({ status: 413, code: 'PAYLOAD_TOO_LARGE' });

    // Verify Express + Multer route enforces 5 MB limit and returns HTTP 413 via errorHandler
    const app = express();
    app.use((req, _res, next) => {
      req.currentOwner = {
        id: TENANT_A,
        tenant_id: TENANT_A,
        name: 'Owner A',
        email: 'a@pg.in',
        password_hash: '',
        phone: null,
        active: true,
        role: 'ADMIN',
      };
      next();
    });
    app.use('/api', simpleOpsRouter);
    app.use(errorHandler);

    const res = await request(app)
      .post('/api/residents/101/documents')
      .field('docType', 'ID_PROOF')
      .attach('file', oversizedBuf, { filename: 'huge.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(413);
    expect(res.body.code).toBe('PAYLOAD_TOO_LARGE');
    expect(mockStore.storedObjects.size).toBe(0);
  });

  it('prevents cross-tenant document upload, listing, and download, and serves downloads as attachment', async () => {
    // Tenant A uploads a valid KYC PDF for resident 101
    const uploaded = await uploadDocument(
      TENANT_A,
      101,
      'ID_PROOF',
      makeFile({ originalname: 'aadhaar.pdf', mimetype: 'application/pdf', buffer: VALID_PDF_BYTES })
    );

    // Tenant B cannot upload to Tenant A's resident 101
    await expect(
      uploadDocument(
        TENANT_B,
        101,
        'ID_PROOF',
        makeFile({ originalname: 'other.pdf', mimetype: 'application/pdf', buffer: VALID_PDF_BYTES })
      )
    ).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });

    // Tenant B cannot list Tenant A's resident documents
    await expect(listDocuments(TENANT_B, 101)).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });

    // Tenant B cannot download Tenant A's document
    await expect(loadDocumentFile(TENANT_B, uploaded.id)).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });

    // Tenant A downloading its own document gets Content-Disposition: attachment + nosniff + no-store
    const headers: Record<string, string> = {};
    let sentBody: Buffer | undefined;
    const req = {
      currentOwner: { id: TENANT_A, tenant_id: TENANT_A },
      params: { docId: String(uploaded.id) },
    } as unknown as Request;
    const res = {
      setHeader: (k: string, v: string) => {
        headers[k.toLowerCase()] = v;
      },
      send: (body: Buffer) => {
        sentBody = body;
      },
    } as unknown as Response;

    await simpleOpsController.downloadDocument(req, res);
    expect(headers['content-disposition']).toBe('attachment; filename="aadhaar.pdf"');
    expect(headers['content-type']).toBe('application/pdf');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['cache-control']).toBe('private, no-store');
    expect(sentBody?.equals(VALID_PDF_BYTES)).toBe(true);
  });
});
