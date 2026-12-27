import bcrypt from 'bcryptjs';
import { env, type AppEnv } from '../config/env.js';
import { execute, queryOne, withTransaction, type DbClient } from './pool.js';
import { currentYearMonth, minusMonths, yearMonthStart, addDays } from '../utils/date.js';
import { addMoney, subMoney, scaleMoney } from '../utils/money.js';
import {
  BedStatus,
  DepositTransactionType,
  DocumentVerificationStatus,
  ExpenseCategory,
  InvoiceStatus,
  LineItemType,
  PaymentMethod,
  PaymentStatus,
  ResidentStatus,
  StayStatus,
  TicketPriority,
  TicketStatus,
} from '../models/enums.js';

export async function seedDatabase(config: AppEnv = env): Promise<void> {
  if (!config.seedEnabled) return;

  await withTransaction(async (conn) => {
    const countRow = await queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM owners', [], conn);
    if (Number(countRow?.cnt ?? 0) > 0) {
      const existing = await queryOne<{ id: number; name: string }>(
        'SELECT id, name FROM owners WHERE LOWER(email) = LOWER(?)',
        [config.ownerEmail],
        conn
      );
      if (existing && config.ownerName.trim() && config.ownerName !== existing.name) {
        await execute('UPDATE owners SET name = ? WHERE id = ?', [config.ownerName, existing.id], conn);
      }
      return;
    }

    const passwordHash = await bcrypt.hash(config.ownerPassword, 10);
    const ownerRes = await execute(
      'INSERT INTO owners (name, email, password_hash, phone, active, role) VALUES (?, ?, ?, ?, TRUE, ?)',
      [config.ownerName, config.ownerEmail.toLowerCase(), passwordHash, '+91 98450 11223', 'ADMIN'],
      conn
    );
    const ownerId = ownerRes.insertId;
    await execute('UPDATE owners SET tenant_id = ? WHERE id = ?', [ownerId, ownerId], conn);
    console.log(`[Seed] Created default owner: ${config.ownerEmail.toLowerCase()}`);

    if (!config.seedSampleData) return;

    const p1 = await createProperty(conn, ownerId, 'Koramangala Heights', '4th Block, 80 Feet Road, Koramangala', 'Bengaluru', 'Karnataka', '560034', 'CO_LIVING', '+91 98450 22334');
    const p2 = await createProperty(conn, ownerId, 'Indiranagar Residency', '12th Main, HAL 2nd Stage, Indiranagar', 'Bengaluru', 'Karnataka', '560038', 'PG', '+91 98450 33445');

    const p1f1 = await createFloor(conn, p1, 'First Floor', 1);
    const p1f2 = await createFloor(conn, p1, 'Second Floor', 2);
    const p2f1 = await createFloor(conn, p2, 'First Floor', 1);

    const r101 = await createRoom(conn, p1f1, '101', 2, 12000, 'AC, Wi-Fi, Attached Bath, Study Desk');
    const b101A = await createBed(conn, r101, '101-A', BedStatus.OCCUPIED, null);
    const b101B = await createBed(conn, r101, '101-B', BedStatus.OCCUPIED, null);

    const r102 = await createRoom(conn, p1f1, '102', 2, 11000, 'Wi-Fi, Balcony, Wardrobe');
    const b102A = await createBed(conn, r102, '102-A', BedStatus.OCCUPIED, null);
    await createBed(conn, r102, '102-B', BedStatus.AVAILABLE, null);

    const r201 = await createRoom(conn, p1f2, '201', 1, 16500, 'AC, Wi-Fi, Private Balcony, Fridge');
    const b201A = await createBed(conn, r201, '201-A', BedStatus.OCCUPIED, null);

    const r202 = await createRoom(conn, p1f2, '202', 3, 8500, 'Wi-Fi, Cupboard, Geyser');
    await createBed(conn, r202, '202-A', BedStatus.AVAILABLE, null);
    await createBed(conn, r202, '202-B', BedStatus.BLOCKED, 'Plumbing renovation');
    await createBed(conn, r202, '202-C', BedStatus.AVAILABLE, null);

    const r301 = await createRoom(conn, p2f1, 'A-101', 2, 10500, 'AC, Wi-Fi, Meals Included');
    const b301A = await createBed(conn, r301, 'A-101-1', BedStatus.OCCUPIED, null);
    await createBed(conn, r301, 'A-101-2', BedStatus.AVAILABLE, null);

    const res1 = await createResident(conn, ownerId, 'Aarav Mehta', '9876543210', 'aarav.mehta@example.in', 'Male', 'Aadhaar', 'XXXX-XXXX-4512', DocumentVerificationStatus.VERIFIED, ResidentStatus.ACTIVE);
    const res2 = await createResident(conn, ownerId, 'Rohan Kulkarni', '9876543211', 'rohan.k@example.in', 'Male', 'PAN', 'ABCPK1234F', DocumentVerificationStatus.VERIFIED, ResidentStatus.ACTIVE);
    const res3 = await createResident(conn, ownerId, 'Priya Nair', '9876543212', 'priya.nair@example.in', 'Female', 'Aadhaar', 'XXXX-XXXX-7821', DocumentVerificationStatus.VERIFIED, ResidentStatus.ACTIVE);
    const res4 = await createResident(conn, ownerId, 'Sneha Iyer', '9876543213', 'sneha.iyer@example.in', 'Female', 'Passport', 'Z4512890', DocumentVerificationStatus.SUBMITTED, ResidentStatus.ACTIVE);
    const res5 = await createResident(conn, ownerId, 'Vikram Deshmukh', '9876543214', 'vikram.d@example.in', 'Male', 'Aadhaar', 'XXXX-XXXX-9910', DocumentVerificationStatus.VERIFIED, ResidentStatus.ACTIVE);
    await createResident(conn, ownerId, 'Ananya Verma', '9876543215', 'ananya.v@example.in', 'Female', 'Aadhaar', 'XXXX-XXXX-3341', DocumentVerificationStatus.PENDING, ResidentStatus.PROSPECT);

    const currYm = currentYearMonth();
    const prevYm = minusMonths(currYm, 1);
    const twoMonthsAgo = yearMonthStart(minusMonths(currYm, 2));

    const s1 = await createStay(conn, res1, b101A, twoMonthsAgo, 12000, 24000);
    const s2 = await createStay(conn, res2, b101B, twoMonthsAgo, 12000, 24000);
    const s3 = await createStay(conn, res3, b102A, yearMonthStart(prevYm), 11000, 20000);
    const s4 = await createStay(conn, res4, b201A, `${prevYm}-10`, 16500, 30000);
    const s5 = await createStay(conn, res5, b301A, twoMonthsAgo, 10500, 20000);

    await createDepositTx(conn, s1, res1, DepositTransactionType.RECEIVED, 24000, twoMonthsAgo, PaymentMethod.UPI, 'UPI-DEP-101');
    await createDepositTx(conn, s2, res2, DepositTransactionType.RECEIVED, 24000, twoMonthsAgo, PaymentMethod.BANK_TRANSFER, 'NEFT-DEP-102');
    await createDepositTx(conn, s3, res3, DepositTransactionType.RECEIVED, 20000, yearMonthStart(prevYm), PaymentMethod.UPI, 'UPI-DEP-103');
    await createDepositTx(conn, s4, res4, DepositTransactionType.RECEIVED, 20000, `${prevYm}-10`, PaymentMethod.UPI, 'UPI-DEP-104');
    await createDepositTx(conn, s5, res5, DepositTransactionType.RECEIVED, 20000, twoMonthsAgo, PaymentMethod.CASH, 'CASH-DEP-105');

    const invPrev1 = await createInvoice(conn, `INV-${prevYm}-001`, s1, res1, p1, prevYm, 12000, 450, 12450, yearMonthStart(prevYm));
    const invPrev2 = await createInvoice(conn, `INV-${prevYm}-002`, s2, res2, p1, prevYm, 12000, 450, 12450, yearMonthStart(prevYm));
    await recordSeedPayment(conn, `RCP-${prevYm}-001`, res1, s1, invPrev1, 12450, `${prevYm}-04`, PaymentMethod.UPI);
    await recordSeedPayment(conn, `RCP-${prevYm}-002`, res2, s2, invPrev2, 12450, `${prevYm}-05`, PaymentMethod.BANK_TRANSFER);

    const invCurr1 = await createInvoice(conn, `INV-${currYm}-001`, s1, res1, p1, currYm, 12000, 450, 10000, yearMonthStart(currYm));
    const invCurr2 = await createInvoice(conn, `INV-${currYm}-002`, s2, res2, p1, currYm, 12000, 450, 12450, yearMonthStart(currYm));
    await createInvoice(conn, `INV-${currYm}-003`, s3, res3, p1, currYm, 11000, 0, 0, yearMonthStart(currYm));
    await createInvoice(conn, `INV-${currYm}-004`, s4, res4, p1, currYm, 16500, 0, 0, yearMonthStart(currYm));
    const invCurr5 = await createInvoice(conn, `INV-${currYm}-005`, s5, res5, p2, currYm, 10500, 0, 10500, yearMonthStart(currYm));

    await recordSeedPayment(conn, `RCP-${currYm}-001`, res1, s1, invCurr1, 10000, `${currYm}-03`, PaymentMethod.UPI);
    await recordSeedPayment(conn, `RCP-${currYm}-002`, res2, s2, invCurr2, 12450, `${currYm}-03`, PaymentMethod.BANK_TRANSFER);
    await recordSeedPayment(conn, `RCP-${currYm}-003`, res5, s5, invCurr5, 10500, `${currYm}-02`, PaymentMethod.CASH);

    const ebRes = await execute(
      `INSERT INTO electricity_bills (property_id, room_id, billing_month, previous_reading, current_reading, units_consumed, rate_per_unit, total_amount, billed_to_invoices, notes)
       VALUES (?, ?, ?, 1200.00, 1300.00, 100.00, 9.00, 900.00, TRUE, 'Monthly sub-meter reading for Room 101')`,
      [p1, r101, currYm],
      conn
    );
    await execute(
      `INSERT INTO electricity_shares (electricity_bill_id, stay_id, resident_id, invoice_id, share_amount) VALUES (?, ?, ?, ?, 450.00), (?, ?, ?, ?, 450.00)`,
      [ebRes.insertId, s1, res1, invCurr1, ebRes.insertId, s2, res2, invCurr2],
      conn
    );

    await createExpense(conn, p1, ExpenseCategory.ELECTRICITY, 'BESCOM Common Area & Lift Bill', 8450, `${currYm}-02`, PaymentMethod.UPI);
    await createExpense(conn, p1, ExpenseCategory.WI_FI, 'ACT Fibernet 1 Gbps Leased Line', 3540, `${currYm}-01`, PaymentMethod.BANK_TRANSFER);
    await createExpense(conn, p1, ExpenseCategory.STAFF_SALARY, 'Caretaker & Housekeeping Salary', 18000, `${currYm}-01`, PaymentMethod.BANK_TRANSFER);
    await createExpense(conn, p1, ExpenseCategory.CLEANING, 'Deep Cleaning Supplies', 2400, `${currYm}-04`, PaymentMethod.CASH);
    await createExpense(conn, p2, ExpenseCategory.REPAIRS, 'Geyser Thermostat Replacement', 1850, `${currYm}-03`, PaymentMethod.UPI);

    await createTicket(conn, p1, p1f1, r102, 'AC cooling low in Room 102', 'Split AC needs gas refill and filter cleaning.', TicketPriority.HIGH, 'Suresh (HVAC Tech)', TicketStatus.IN_PROGRESS);
    await createTicket(conn, p1, p1f2, r202, 'Bathroom tap leakage', 'Washbasin tap dripping continuously.', TicketPriority.MEDIUM, 'Ramesh (Plumber)', TicketStatus.OPEN);
    await createTicket(conn, p2, p2f1, r301, 'Wi-Fi router intermittent drops', 'Signal drops on 1st floor corridor.', TicketPriority.LOW, 'Karthik (IT)', TicketStatus.RESOLVED);
  });
}

async function createProperty(conn: DbClient, ownerId: number, name: string, addr: string, city: string, state: string, pin: string, type: string, phone: string) {
  const res = await execute(
    'INSERT INTO properties (owner_id, name, address, city, state, pincode, property_type, contact_phone) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [ownerId, name, addr, city, state, pin, type, phone],
    conn
  );
  return res.insertId;
}

async function createFloor(conn: DbClient, propertyId: number, name: string, num: number) {
  const res = await execute('INSERT INTO floors (property_id, name, floor_number) VALUES (?, ?, ?)', [propertyId, name, num], conn);
  return res.insertId;
}

async function createRoom(conn: DbClient, floorId: number, num: string, cap: number, rent: number, amenities: string) {
  const res = await execute(
    'INSERT INTO rooms (floor_id, room_number, sharing_capacity, base_rent, amenities) VALUES (?, ?, ?, ?, ?)',
    [floorId, num, cap, scaleMoney(rent), amenities],
    conn
  );
  return res.insertId;
}

async function createBed(conn: DbClient, roomId: number, label: string, status: BedStatus, blockedReason: string | null) {
  const res = await execute(
    'INSERT INTO beds (room_id, bed_label, status, blocked_reason) VALUES (?, ?, ?, ?)',
    [roomId, label, status, blockedReason],
    conn
  );
  return res.insertId;
}

async function createResident(
  conn: DbClient,
  ownerId: number,
  name: string,
  mobile: string,
  email: string,
  gender: string,
  docType: string,
  docNum: string,
  verStatus: DocumentVerificationStatus,
  status: ResidentStatus
) {
  const res = await execute(
    `INSERT INTO residents (owner_id, full_name, mobile, email, gender, emergency_contact_name, emergency_contact_phone, emergency_contact_relation, id_document_type, id_document_number, document_verification_status, status)
     VALUES (?, ?, ?, ?, ?, 'Family Contact', '9900112233', 'Parent', ?, ?, ?, ?)`,
    [ownerId, name, mobile, email, gender, docType, docNum, verStatus, status],
    conn
  );
  return res.insertId;
}

async function createStay(conn: DbClient, residentId: number, bedId: number, moveIn: string, rent: number, deposit: number) {
  const res = await execute(
    `INSERT INTO stays (resident_id, bed_id, move_in_date, monthly_rent, expected_deposit, status, active_bed_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [residentId, bedId, moveIn, scaleMoney(rent), scaleMoney(deposit), StayStatus.ACTIVE, bedId],
    conn
  );
  return res.insertId;
}

async function createDepositTx(conn: DbClient, stayId: number, residentId: number, type: DepositTransactionType, amt: number, date: string, method: PaymentMethod, ref: string) {
  await execute(
    `INSERT INTO deposit_transactions (stay_id, resident_id, transaction_type, amount, transaction_date, payment_method, reference_number, reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'Initial security deposit')`,
    [stayId, residentId, type, scaleMoney(amt), date, method, ref],
    conn
  );
}

async function createInvoice(conn: DbClient, num: string, stayId: number, residentId: number, propertyId: number, month: string, rent: number, elec: number, paid: number, issueDate: string) {
  const total = addMoney(rent, elec);
  const balance = subMoney(total, paid);
  const dueDate = addDays(issueDate, 5);
  let status: InvoiceStatus = InvoiceStatus.ISSUED;
  if (balance <= 0 && total > 0) status = InvoiceStatus.PAID;
  else if (paid > 0) status = InvoiceStatus.PARTIALLY_PAID;

  const res = await execute(
    `INSERT INTO invoices (invoice_number, stay_id, resident_id, property_id, billing_month, issue_date, due_date, rent_amount, electricity_amount, other_charges, total_amount, paid_amount, balance_due, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0.00, ?, ?, ?, ?)`,
    [num, stayId, residentId, propertyId, month, issueDate, dueDate, scaleMoney(rent), scaleMoney(elec), total, scaleMoney(paid), balance, status],
    conn
  );
  const invId = res.insertId;
  await execute(
    'INSERT INTO invoice_line_items (invoice_id, item_type, description, amount) VALUES (?, ?, ?, ?)',
    [invId, LineItemType.RENT, `Monthly Rent (${month})`, scaleMoney(rent)],
    conn
  );
  if (elec > 0) {
    await execute(
      'INSERT INTO invoice_line_items (invoice_id, item_type, description, amount) VALUES (?, ?, ?, ?)',
      [invId, LineItemType.ELECTRICITY, `Electricity Share (${month})`, scaleMoney(elec)],
      conn
    );
  }
  return invId;
}

async function recordSeedPayment(conn: DbClient, receipt: string, residentId: number, stayId: number, invoiceId: number, amt: number, date: string, method: PaymentMethod) {
  const res = await execute(
    `INSERT INTO payments (receipt_number, resident_id, stay_id, payment_date, amount, payment_method, status, is_reversal)
     VALUES (?, ?, ?, ?, ?, ?, ?, FALSE)`,
    [receipt, residentId, stayId, date, scaleMoney(amt), method, PaymentStatus.COMPLETED],
    conn
  );
  await execute(
    'INSERT INTO payment_allocations (payment_id, invoice_id, allocated_amount) VALUES (?, ?, ?)',
    [res.insertId, invoiceId, scaleMoney(amt)],
    conn
  );
}

async function createExpense(conn: DbClient, propertyId: number, category: ExpenseCategory, desc: string, amt: number, date: string, method: PaymentMethod) {
  await execute(
    `INSERT INTO expenses (property_id, category, description, amount, expense_date, payment_method, is_adjustment)
     VALUES (?, ?, ?, ?, ?, ?, FALSE)`,
    [propertyId, category, desc, scaleMoney(amt), date, method],
    conn
  );
}

async function createTicket(conn: DbClient, propertyId: number, floorId: number, roomId: number, title: string, desc: string, priority: TicketPriority, staff: string, status: TicketStatus) {
  const res = await execute(
    `INSERT INTO maintenance_tickets (property_id, floor_id, room_id, title, description, priority, assigned_staff, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [propertyId, floorId, roomId, title, desc, priority, staff, status],
    conn
  );
  await execute(
    `INSERT INTO maintenance_status_history (ticket_id, from_status, to_status, remarks, changed_by)
     VALUES (?, NULL, ?, 'Ticket created', ?)`,
    [res.insertId, TicketStatus.OPEN, env.ownerName],
    conn
  );
  if (status !== TicketStatus.OPEN) {
    await execute(
      `INSERT INTO maintenance_status_history (ticket_id, from_status, to_status, remarks, changed_by)
       VALUES (?, ?, ?, ?, ?)`,
      [res.insertId, TicketStatus.OPEN, status, `Status updated to ${status}`, env.ownerName],
      conn
    );
  }
}
