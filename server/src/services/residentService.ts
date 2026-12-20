import { execute, query, queryOne } from '../db/pool.js';
import {
  DocumentVerificationStatus,
  ResidentStatus,
} from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';
import { normalizeDateValue, normalizeTimestamp } from '../utils/date.js';
import { scaleMoney } from '../utils/money.js';
import { sumPendingDuesForResident } from './invoiceService.js';
import { findActiveStayLocationForResident } from './stayService.js';

export interface ResidentSummaryDto {
  id: number;
  fullName: string;
  mobile: string;
  email: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  permanentAddress: string | null;
  currentAddress: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelation: string | null;
  idDocumentType: string | null;
  idDocumentNumber: string | null;
  documentVerificationStatus: DocumentVerificationStatus;
  status: ResidentStatus;
  notes: string | null;
  activeStayId: number | null;
  currentProperty: string | null;
  currentRoom: string | null;
  currentBed: string | null;
  outstandingDues: number;
  hasIdProof: boolean;
  hasAgreement: boolean;
  hasEmergencyContact: boolean;
  kycPending: boolean;
}

export interface ResidentUpsertCmd {
  fullName: string;
  mobile: string;
  email?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  permanentAddress?: string | null;
  currentAddress?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  emergencyContactRelation?: string | null;
  idDocumentType?: string | null;
  idDocumentNumber?: string | null;
  documentVerificationStatus?: DocumentVerificationStatus | null;
  status?: ResidentStatus | null;
  notes?: string | null;
}

interface ResidentRow {
  id: number;
  owner_id: number;
  full_name: string;
  mobile: string;
  email: string | null;
  gender: string | null;
  date_of_birth: string | null;
  permanent_address: string | null;
  current_address: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  emergency_contact_relation: string | null;
  id_document_type: string | null;
  id_document_number: string | null;
  document_verification_status: DocumentVerificationStatus;
  status: ResidentStatus;
  notes: string | null;
}

async function toSummary(r: ResidentRow): Promise<ResidentSummaryDto> {
  const activeStay = await findActiveStayLocationForResident(r.id);
  const dues = await sumPendingDuesForResident(r.id);

  const docTypes = await query<{ doc_type: string }>(
    'SELECT DISTINCT doc_type FROM resident_documents WHERE resident_id = ?',
    [r.id]
  );
  const docSet = new Set(docTypes.map((d) => d.doc_type));

  const hasIdProof =
    docSet.has('ID_PROOF') || Boolean(r.id_document_number && r.id_document_number.trim());
  const hasAgreement = docSet.has('AGREEMENT');
  const hasEmergencyContact = Boolean(
    r.emergency_contact_name &&
      r.emergency_contact_name.trim() &&
      r.emergency_contact_phone &&
      r.emergency_contact_phone.trim()
  );
  const kycPending = !(hasIdProof && hasAgreement && hasEmergencyContact);

  return {
    id: Number(r.id),
    fullName: r.full_name,
    mobile: r.mobile,
    email: r.email ?? null,
    gender: r.gender ?? null,
    dateOfBirth: normalizeDateValue(r.date_of_birth),
    permanentAddress: r.permanent_address ?? null,
    currentAddress: r.current_address ?? null,
    emergencyContactName: r.emergency_contact_name ?? null,
    emergencyContactPhone: r.emergency_contact_phone ?? null,
    emergencyContactRelation: r.emergency_contact_relation ?? null,
    idDocumentType: r.id_document_type ?? null,
    idDocumentNumber: r.id_document_number ?? null,
    documentVerificationStatus: r.document_verification_status,
    status: r.status,
    notes: r.notes ?? null,
    activeStayId: activeStay ? activeStay.stayId : null,
    currentProperty: activeStay ? activeStay.propertyName : null,
    currentRoom: activeStay ? activeStay.roomNumber : null,
    currentBed: activeStay ? activeStay.bedLabel : null,
    outstandingDues: scaleMoney(dues),
    hasIdProof,
    hasAgreement,
    hasEmergencyContact,
    kycPending,
  };
}

export async function listResidents(
  ownerId: number,
  q: string | null,
  status: ResidentStatus | null,
  kycPendingOnly: boolean | null
): Promise<ResidentSummaryDto[]> {
  const search = q && q.trim() ? `%${q.trim().toLowerCase()}%` : null;
  const rows = await query<ResidentRow>(
    `SELECT * FROM residents
     WHERE owner_id = ?
       AND (? IS NULL OR status = ?)
       AND (? IS NULL OR LOWER(full_name) LIKE ? OR LOWER(mobile) LIKE ? OR LOWER(COALESCE(email, '')) LIKE ?)
     ORDER BY created_at DESC`,
    [ownerId, status, status, search, search, search, search]
  );

  const all = await Promise.all(rows.map((r) => toSummary(r)));
  if (kycPendingOnly === true) {
    return all.filter((item) => item.kycPending);
  }
  return all;
}

export async function createResident(ownerId: number, cmd: ResidentUpsertCmd): Promise<ResidentSummaryDto> {
  const res = await execute(
    `INSERT INTO residents (
       owner_id, full_name, mobile, email, gender, date_of_birth,
       permanent_address, current_address, emergency_contact_name,
       emergency_contact_phone, emergency_contact_relation,
       id_document_type, id_document_number, document_verification_status, status, notes
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      ownerId,
      cmd.fullName.trim(),
      cmd.mobile.trim(),
      cmd.email ?? null,
      cmd.gender ?? null,
      cmd.dateOfBirth ?? null,
      cmd.permanentAddress ?? null,
      cmd.currentAddress ?? null,
      cmd.emergencyContactName ?? null,
      cmd.emergencyContactPhone ?? null,
      cmd.emergencyContactRelation ?? null,
      cmd.idDocumentType ?? null,
      cmd.idDocumentNumber ?? null,
      cmd.documentVerificationStatus ?? DocumentVerificationStatus.PENDING,
      cmd.status ?? ResidentStatus.PROSPECT,
      cmd.notes ?? null,
    ]
  );
  const row = await queryOne<ResidentRow>('SELECT * FROM residents WHERE id = ?', [res.insertId]);
  return toSummary(row!);
}

export async function updateResident(id: number, cmd: ResidentUpsertCmd): Promise<ResidentSummaryDto> {
  const existing = await queryOne<ResidentRow>('SELECT * FROM residents WHERE id = ?', [id]);
  if (!existing) throw ApiError.notFound('Resident not found');

  await execute(
    `UPDATE residents SET
       full_name = ?, mobile = ?, email = ?, gender = ?, date_of_birth = ?,
       permanent_address = ?, current_address = ?, emergency_contact_name = ?,
       emergency_contact_phone = ?, emergency_contact_relation = ?,
       id_document_type = ?, id_document_number = ?,
       document_verification_status = ?, status = ?, notes = ?
     WHERE id = ?`,
    [
      cmd.fullName.trim(),
      cmd.mobile.trim(),
      cmd.email ?? null,
      cmd.gender ?? null,
      cmd.dateOfBirth ?? null,
      cmd.permanentAddress ?? null,
      cmd.currentAddress ?? null,
      cmd.emergencyContactName ?? null,
      cmd.emergencyContactPhone ?? null,
      cmd.emergencyContactRelation ?? null,
      cmd.idDocumentType ?? null,
      cmd.idDocumentNumber ?? null,
      cmd.documentVerificationStatus ?? existing.document_verification_status,
      cmd.status ?? existing.status,
      cmd.notes ?? null,
      id,
    ]
  );
  const updated = await queryOne<ResidentRow>('SELECT * FROM residents WHERE id = ?', [id]);
  return toSummary(updated!);
}

export async function getResidentProfile(id: number) {
  const r = await queryOne<ResidentRow>('SELECT * FROM residents WHERE id = ?', [id]);
  if (!r) throw ApiError.notFound('Resident not found');

  const summary = await toSummary(r);

  const stayRows = await query<{
    id: number;
    property_name: string;
    floor_name: string;
    room_number: string;
    bed_label: string;
    move_in_date: string;
    move_out_date: string | null;
    monthly_rent: string | number;
    expected_deposit: string | number;
    status: string;
    checkout_reason: string | null;
  }>(
    `SELECT s.id, p.name AS property_name, fl.name AS floor_name, rm.room_number, b.bed_label,
            s.move_in_date, s.move_out_date, s.monthly_rent, s.expected_deposit, s.status, s.checkout_reason
     FROM stays s
     JOIN beds b ON s.bed_id = b.id
     JOIN rooms rm ON b.room_id = rm.id
     JOIN floors fl ON rm.floor_id = fl.id
     JOIN properties p ON fl.property_id = p.id
     WHERE s.resident_id = ?
     ORDER BY s.move_in_date DESC`,
    [id]
  );
  const stays = stayRows.map((s) => ({
    id: Number(s.id),
    propertyName: s.property_name,
    floorName: s.floor_name,
    roomNumber: s.room_number,
    bedLabel: s.bed_label,
    moveInDate: normalizeDateValue(s.move_in_date),
    moveOutDate: normalizeDateValue(s.move_out_date),
    monthlyRent: scaleMoney(s.monthly_rent),
    expectedDeposit: scaleMoney(s.expected_deposit),
    status: s.status,
    checkoutReason: s.checkout_reason ?? null,
  }));

  const invRows = await query<{
    id: number;
    invoice_number: string;
    billing_month: string;
    rent_amount: string | number;
    electricity_amount: string | number;
    other_charges: string | number;
    total_amount: string | number;
    paid_amount: string | number;
    balance_due: string | number;
    status: string;
  }>('SELECT * FROM invoices WHERE resident_id = ? ORDER BY billing_month DESC', [id]);
  const invoices = invRows.map((i) => ({
    id: Number(i.id),
    invoiceNumber: i.invoice_number,
    billingMonth: i.billing_month,
    rentAmount: scaleMoney(i.rent_amount),
    electricityAmount: scaleMoney(i.electricity_amount),
    otherCharges: scaleMoney(i.other_charges),
    totalAmount: scaleMoney(i.total_amount),
    paidAmount: scaleMoney(i.paid_amount),
    balanceDue: scaleMoney(i.balance_due),
    status: i.status,
  }));

  const payRows = await query<{
    id: number;
    receipt_number: string;
    payment_date: string;
    amount: string | number;
    payment_method: string;
    status: string;
    is_reversal: number | boolean;
    reversal_reason: string | null;
  }>('SELECT * FROM payments WHERE resident_id = ? ORDER BY payment_date DESC, id DESC', [id]);
  const payments = payRows.map((p) => ({
    id: Number(p.id),
    receiptNumber: p.receipt_number,
    paymentDate: normalizeDateValue(p.payment_date),
    amount: scaleMoney(p.amount),
    paymentMethod: p.payment_method,
    status: p.status,
    reversal: Boolean(p.is_reversal),
    reversalReason: p.reversal_reason ?? null,
  }));

  const depRows = await query<{
    id: number;
    stay_id: number;
    transaction_type: string;
    amount: string | number;
    transaction_date: string;
    payment_method: string | null;
    reason: string | null;
  }>('SELECT * FROM deposit_transactions WHERE resident_id = ? ORDER BY transaction_date DESC, id DESC', [id]);
  const deposits = depRows.map((d) => ({
    id: Number(d.id),
    stayId: Number(d.stay_id),
    transactionType: d.transaction_type,
    amount: scaleMoney(d.amount),
    transactionDate: normalizeDateValue(d.transaction_date),
    paymentMethod: d.payment_method ?? null,
    reason: d.reason ?? null,
  }));

  const docRows = await query<{
    id: number;
    doc_type: string;
    file_name: string;
    content_type: string;
    file_size: number;
    created_at: Date | string;
  }>('SELECT * FROM resident_documents WHERE resident_id = ? ORDER BY created_at DESC', [id]);
  const documents = docRows.map((d) => ({
    id: Number(d.id),
    docType: d.doc_type,
    fileName: d.file_name,
    contentType: d.content_type,
    fileSize: Number(d.file_size),
    createdAt: normalizeTimestamp(d.created_at),
  }));

  return {
    resident: summary,
    stays,
    invoices,
    payments,
    deposits,
    documents,
  };
}
