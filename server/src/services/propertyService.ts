import { execute, query, queryOne, withTransaction, type DbClient } from '../db/pool.js';
import { BedStatus, BookingStatus, StayStatus } from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';
import { normalizeDateValue } from '../utils/date.js';
import { scaleMoney } from '../utils/money.js';

export interface PropertyDto {
  id: number;
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string | null;
  propertyType: string;
  contactPhone: string | null;
  notes: string | null;
  archived: boolean;
  totalBeds: number;
  occupiedBeds: number;
  availableBeds: number;
  reservedBeds: number;
  blockedBeds: number;
}

export interface BedMapBedDto {
  id: number;
  bedLabel: string;
  status: BedStatus;
  blockedReason: string | null;
  archived: boolean;
  residentId: number | null;
  residentName: string | null;
  stayId: number | null;
  monthlyRent: number;
  expectedMoveOutDate: string | null;
  bookingId: number | null;
  bookingNumber: string | null;
  bookingResidentName: string | null;
  expectedMoveInDate: string | null;
}

export interface BedMapRoomDto {
  id: number;
  roomNumber: string;
  sharingCapacity: number;
  baseRent: number;
  amenities: string | null;
  archived: boolean;
  beds: BedMapBedDto[];
}

export interface BedMapFloorDto {
  id: number;
  name: string;
  floorNumber: number;
  archived: boolean;
  rooms: BedMapRoomDto[];
}

export interface BedMapPropertyDto {
  id: number;
  name: string;
  city: string;
  address: string;
  floors: BedMapFloorDto[];
}

export interface QuickSetupRoomSpec {
  roomNumber: string;
  sharingCapacity: number;
  baseRent: number;
  amenities?: string | null;
}

export interface QuickSetupFloorSpec {
  name: string;
  floorNumber: number;
  rooms: QuickSetupRoomSpec[];
}

export interface QuickSetupCmd {
  name: string;
  address: string;
  city: string;
  state: string;
  pincode?: string | null;
  propertyType?: string | null;
  contactPhone?: string | null;
  notes?: string | null;
  floors: QuickSetupFloorSpec[];
}

export interface BulkRoomsCmd {
  prefix?: string | null;
  startNumber: number;
  count: number;
  sharingCapacity: number;
  baseRent: number;
  amenities?: string | null;
}

export interface CsvImportRowError {
  rowNumber: number;
  rawRow: string;
  error: string;
}

export interface CsvImportPreview {
  totalRows: number;
  validRows: number;
  previewRows: Record<string, unknown>[];
  errors: CsvImportRowError[];
}

interface PropertyRow {
  id: number;
  owner_id: number;
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string | null;
  property_type: string;
  contact_phone: string | null;
  notes: string | null;
  archived: number | boolean;
}

interface FloorRow {
  id: number;
  property_id: number;
  name: string;
  floor_number: number;
  archived: number | boolean;
}

interface RoomRow {
  id: number;
  floor_id: number;
  room_number: string;
  sharing_capacity: number;
  base_rent: string | number;
  amenities: string | null;
  archived: number | boolean;
}

interface BedRow {
  id: number;
  room_id: number;
  bed_label: string;
  status: BedStatus;
  blocked_reason: string | null;
  archived: number | boolean;
}

function bedSuffix(idx: number): string {
  return idx < 26 ? String.fromCharCode(65 + idx) : String(idx + 1);
}

async function autoCreateBedsForRoom(conn: DbClient, roomId: number, roomNumber: string, count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    await execute(
      'INSERT INTO beds (room_id, bed_label, status) VALUES (?, ?, ?)',
      [roomId, `${roomNumber}-${bedSuffix(i)}`, BedStatus.AVAILABLE],
      conn
    );
  }
}

async function toPropertyDto(p: PropertyRow, conn?: DbClient): Promise<PropertyDto> {
  const beds = await query<{ status: BedStatus }>(
    `SELECT b.status
     FROM beds b
     JOIN rooms r ON b.room_id = r.id
     JOIN floors f ON r.floor_id = f.id
     WHERE f.property_id = ? AND b.archived = FALSE`,
    [p.id],
    conn
  );
  const totalBeds = beds.length;
  const occupiedBeds = beds.filter((b) => b.status === BedStatus.OCCUPIED).length;
  const availableBeds = beds.filter((b) => b.status === BedStatus.AVAILABLE).length;
  const reservedBeds = beds.filter((b) => b.status === BedStatus.RESERVED).length;
  const blockedBeds = beds.filter((b) => b.status === BedStatus.BLOCKED).length;

  return {
    id: Number(p.id),
    name: p.name,
    address: p.address,
    city: p.city,
    state: p.state,
    pincode: p.pincode ?? null,
    propertyType: p.property_type,
    contactPhone: p.contact_phone ?? null,
    notes: p.notes ?? null,
    archived: Boolean(p.archived),
    totalBeds,
    occupiedBeds,
    availableBeds,
    reservedBeds,
    blockedBeds,
  };
}

export async function listProperties(ownerId: number, includeArchived: boolean): Promise<PropertyDto[]> {
  const sql = includeArchived
    ? 'SELECT * FROM properties WHERE owner_id = ? ORDER BY name ASC'
    : 'SELECT * FROM properties WHERE owner_id = ? AND archived = FALSE ORDER BY name ASC';
  const rows = await query<PropertyRow>(sql, [ownerId]);
  return Promise.all(rows.map((r) => toPropertyDto(r)));
}

export async function createProperty(
  ownerId: number,
  data: {
    name: string;
    address: string;
    city: string;
    state: string;
    pincode?: string | null;
    propertyType?: string | null;
    contactPhone?: string | null;
    notes?: string | null;
  }
): Promise<PropertyDto> {
  const propType = data.propertyType && data.propertyType.trim() ? data.propertyType.trim() : 'PG';
  const res = await execute(
    `INSERT INTO properties (owner_id, name, address, city, state, pincode, property_type, contact_phone, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      ownerId,
      data.name.trim(),
      data.address.trim(),
      data.city.trim(),
      data.state.trim(),
      data.pincode ?? null,
      propType,
      data.contactPhone ?? null,
      data.notes ?? null,
    ]
  );
  const row = await queryOne<PropertyRow>('SELECT * FROM properties WHERE id = ?', [res.insertId]);
  return toPropertyDto(row!);
}

export async function updateProperty(
  id: number,
  data: {
    name: string;
    address: string;
    city: string;
    state: string;
    pincode?: string | null;
    propertyType?: string | null;
    contactPhone?: string | null;
    notes?: string | null;
    archived?: boolean | null;
  }
): Promise<PropertyDto> {
  const existing = await queryOne<PropertyRow>('SELECT * FROM properties WHERE id = ?', [id]);
  if (!existing) throw ApiError.notFound('Property not found');

  const propType = data.propertyType && data.propertyType.trim() ? data.propertyType.trim() : existing.property_type;
  const archived = data.archived !== undefined && data.archived !== null ? data.archived : Boolean(existing.archived);

  await execute(
    `UPDATE properties
     SET name = ?, address = ?, city = ?, state = ?, pincode = ?, property_type = ?, contact_phone = ?, notes = ?, archived = ?
     WHERE id = ?`,
    [
      data.name.trim(),
      data.address.trim(),
      data.city.trim(),
      data.state.trim(),
      data.pincode ?? null,
      propType,
      data.contactPhone ?? null,
      data.notes ?? null,
      archived,
      id,
    ]
  );
  const updated = await queryOne<PropertyRow>('SELECT * FROM properties WHERE id = ?', [id]);
  return toPropertyDto(updated!);
}

export async function quickSetup(ownerId: number, cmd: QuickSetupCmd): Promise<PropertyDto> {
  if (!cmd.floors || cmd.floors.length === 0) {
    throw ApiError.badRequest('At least one floor is required for Quick Setup.');
  }

  return withTransaction(async (conn) => {
    const propType = cmd.propertyType && cmd.propertyType.trim() ? cmd.propertyType.trim() : 'PG';
    const propRes = await execute(
      `INSERT INTO properties (owner_id, name, address, city, state, pincode, property_type, contact_phone, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ownerId,
        cmd.name.trim(),
        cmd.address.trim(),
        cmd.city.trim(),
        cmd.state.trim(),
        cmd.pincode ?? null,
        propType,
        cmd.contactPhone ?? null,
        cmd.notes ?? null,
      ],
      conn
    );
    const propId = propRes.insertId;

    const seenFloors = new Set<number>();
    for (const fSpec of cmd.floors) {
      if (fSpec.floorNumber === null || fSpec.floorNumber === undefined || seenFloors.has(fSpec.floorNumber)) {
        throw ApiError.badRequest(`Duplicate or missing floor number: ${fSpec.floorNumber}`);
      }
      seenFloors.add(fSpec.floorNumber);
      if (!fSpec.rooms || fSpec.rooms.length === 0) {
        throw ApiError.badRequest(`Floor ${fSpec.name} must have at least one room.`);
      }

      const floorRes = await execute(
        'INSERT INTO floors (property_id, name, floor_number) VALUES (?, ?, ?)',
        [propId, fSpec.name.trim(), fSpec.floorNumber],
        conn
      );
      const floorId = floorRes.insertId;

      const seenRooms = new Set<string>();
      for (const rSpec of fSpec.rooms) {
        const rNum = (rSpec.roomNumber ?? '').trim();
        if (!rNum || seenRooms.has(rNum.toLowerCase())) {
          throw ApiError.badRequest(`Duplicate or empty room number '${rNum}' on ${fSpec.name.trim()}`);
        }
        seenRooms.add(rNum.toLowerCase());
        if (!rSpec.sharingCapacity || rSpec.sharingCapacity < 1 || rSpec.sharingCapacity > 20) {
          throw ApiError.badRequest(`Invalid sharing capacity for Room ${rNum}`);
        }
        const rent = scaleMoney(rSpec.baseRent);
        if (rent <= 0) {
          throw ApiError.badRequest(`Base rent must be positive for Room ${rNum}`);
        }

        const roomRes = await execute(
          'INSERT INTO rooms (floor_id, room_number, sharing_capacity, base_rent, amenities) VALUES (?, ?, ?, ?, ?)',
          [floorId, rNum, rSpec.sharingCapacity, rent, rSpec.amenities ?? null],
          conn
        );
        await autoCreateBedsForRoom(conn, roomRes.insertId, rNum, rSpec.sharingCapacity);
      }
    }

    const row = await queryOne<PropertyRow>('SELECT * FROM properties WHERE id = ?', [propId], conn);
    return toPropertyDto(row!, conn);
  });
}

export async function createFloor(propertyId: number, name: string, floorNumber: number) {
  const prop = await queryOne<PropertyRow>('SELECT id FROM properties WHERE id = ?', [propertyId]);
  if (!prop) throw ApiError.notFound('Property not found');

  const res = await execute(
    'INSERT INTO floors (property_id, name, floor_number) VALUES (?, ?, ?)',
    [propertyId, name.trim(), floorNumber]
  );
  return {
    id: res.insertId,
    propertyId,
    name: name.trim(),
    floorNumber,
  };
}

export async function createRoom(
  floorId: number,
  roomNumber: string,
  sharingCapacity: number,
  baseRent: number,
  amenities: string | null | undefined,
  autoCreateBeds: boolean,
  conn?: DbClient
) {
  const run = async (c: DbClient) => {
    const floor = await queryOne<FloorRow>('SELECT * FROM floors WHERE id = ?', [floorId], c);
    if (!floor) throw ApiError.notFound('Floor not found');

    const scaledRent = scaleMoney(baseRent);
    const trimmedRoom = roomNumber.trim();
    const res = await execute(
      'INSERT INTO rooms (floor_id, room_number, sharing_capacity, base_rent, amenities) VALUES (?, ?, ?, ?, ?)',
      [floorId, trimmedRoom, sharingCapacity, scaledRent, amenities ?? null],
      c
    );
    if (autoCreateBeds) {
      await autoCreateBedsForRoom(c, res.insertId, trimmedRoom, sharingCapacity);
    }
    return {
      id: res.insertId,
      floorId,
      roomNumber: trimmedRoom,
      sharingCapacity,
      baseRent: scaledRent,
    };
  };

  return conn ? run(conn) : withTransaction(run);
}

export async function updateRoomCapacity(
  roomId: number,
  newCapacity: number,
  baseRent?: number | null,
  amenities?: string | null
) {
  if (!newCapacity || newCapacity < 1 || newCapacity > 20) {
    throw ApiError.badRequest('Sharing capacity must be between 1 and 20.');
  }

  return withTransaction(async (conn) => {
    const room = await queryOne<RoomRow>('SELECT * FROM rooms WHERE id = ?', [roomId], conn);
    if (!room) throw ApiError.notFound('Room not found');

    const allBeds = await query<BedRow>(
      'SELECT * FROM beds WHERE room_id = ? ORDER BY bed_label ASC',
      [roomId],
      conn
    );
    const activeBeds = allBeds.filter((b) => !Boolean(b.archived));
    const currentCount = activeBeds.length;

    if (newCapacity > currentCount) {
      const toAdd = newCapacity - currentCount;
      const existingLabels = new Set(allBeds.map((b) => b.bed_label));
      let letterIdx = 0;
      let added = 0;
      while (added < toAdd) {
        const label = `${room.room_number}-${bedSuffix(letterIdx++)}`;
        if (!existingLabels.has(label)) {
          await execute(
            'INSERT INTO beds (room_id, bed_label, status) VALUES (?, ?, ?)',
            [roomId, label, BedStatus.AVAILABLE],
            conn
          );
          existingLabels.add(label);
          added++;
        }
      }
    } else if (newCapacity < currentCount) {
      const toRemove = currentCount - newCapacity;
      const removable = activeBeds
        .filter((b) => b.status === BedStatus.AVAILABLE)
        .sort((a, b) => b.bed_label.localeCompare(a.bed_label));
      if (removable.length < toRemove) {
        throw ApiError.conflict(
          `Cannot reduce capacity to ${newCapacity}: only ${removable.length} extra bed(s) are Available. Occupied, Reserved, or Blocked beds cannot be removed.`
        );
      }
      for (let i = 0; i < toRemove; i++) {
        await execute('UPDATE beds SET archived = TRUE WHERE id = ?', [removable[i].id], conn);
      }
    }

    const nextRent = baseRent && baseRent > 0 ? scaleMoney(baseRent) : scaleMoney(room.base_rent);
    const nextAmenities = amenities !== undefined ? amenities : room.amenities;
    await execute(
      'UPDATE rooms SET sharing_capacity = ?, base_rent = ?, amenities = ? WHERE id = ?',
      [newCapacity, nextRent, nextAmenities, roomId],
      conn
    );

    return {
      id: Number(room.id),
      roomNumber: room.room_number,
      sharingCapacity: newCapacity,
      baseRent: nextRent,
    };
  });
}

export async function bulkAddRooms(floorId: number, cmd: BulkRoomsCmd) {
  if (!cmd.count || cmd.count < 1 || cmd.count > 50) {
    throw ApiError.badRequest('Room count must be between 1 and 50.');
  }

  return withTransaction(async (conn) => {
    const floor = await queryOne<FloorRow>('SELECT * FROM floors WHERE id = ?', [floorId], conn);
    if (!floor) throw ApiError.notFound('Floor not found');

    const created = [];
    const prefix = (cmd.prefix ?? '').trim();
    const start = cmd.startNumber ?? 101;
    for (let i = 0; i < cmd.count; i++) {
      const roomNo = `${prefix}${start + i}`;
      created.push(
        await createRoom(floorId, roomNo, cmd.sharingCapacity, cmd.baseRent, cmd.amenities, true, conn)
      );
    }
    return created;
  });
}

export async function duplicateRoom(roomId: number, newRoomNumber: string) {
  const src = await queryOne<RoomRow>('SELECT * FROM rooms WHERE id = ?', [roomId]);
  if (!src) throw ApiError.notFound('Room not found');
  return createRoom(
    Number(src.floor_id),
    newRoomNumber,
    Number(src.sharing_capacity),
    scaleMoney(src.base_rent),
    src.amenities,
    true
  );
}

export async function duplicateFloor(floorId: number, newFloorName: string, newFloorNumber: number) {
  return withTransaction(async (conn) => {
    const srcFloor = await queryOne<FloorRow>('SELECT * FROM floors WHERE id = ?', [floorId], conn);
    if (!srcFloor) throw ApiError.notFound('Floor not found');

    const copyRes = await execute(
      'INSERT INTO floors (property_id, name, floor_number) VALUES (?, ?, ?)',
      [srcFloor.property_id, newFloorName.trim(), newFloorNumber],
      conn
    );
    const copyId = copyRes.insertId;

    const srcRooms = await query<RoomRow>(
      'SELECT * FROM rooms WHERE floor_id = ? AND archived = FALSE ORDER BY room_number ASC',
      [floorId],
      conn
    );
    let idx = 1;
    for (const sr of srcRooms) {
      const newRoomNo = `${newFloorNumber}${String(idx++).padStart(2, '0')}`;
      await createRoom(
        copyId,
        newRoomNo,
        Number(sr.sharing_capacity),
        scaleMoney(sr.base_rent),
        sr.amenities,
        true,
        conn
      );
    }

    return {
      id: copyId,
      name: newFloorName.trim(),
      floorNumber: newFloorNumber,
      roomsCopied: srcRooms.length,
    };
  });
}

export async function createBed(roomId: number, bedLabel: string) {
  const room = await queryOne<RoomRow>('SELECT * FROM rooms WHERE id = ?', [roomId]);
  if (!room) throw ApiError.notFound('Room not found');

  const res = await execute(
    'INSERT INTO beds (room_id, bed_label, status) VALUES (?, ?, ?)',
    [roomId, bedLabel.trim(), BedStatus.AVAILABLE]
  );
  return {
    id: res.insertId,
    roomId,
    bedLabel: bedLabel.trim(),
    status: BedStatus.AVAILABLE,
  };
}

export async function updateBedStatus(
  bedId: number,
  status?: BedStatus | null,
  reason?: string | null,
  archived?: boolean | null
) {
  return withTransaction(async (conn) => {
    const bed = await queryOne<BedRow>('SELECT * FROM beds WHERE id = ? FOR UPDATE', [bedId], conn);
    if (!bed) throw ApiError.notFound('Bed not found');

    if (
      (bed.status === BedStatus.OCCUPIED || bed.status === BedStatus.RESERVED) &&
      (status === BedStatus.BLOCKED || status === BedStatus.AVAILABLE || archived === true)
    ) {
      throw ApiError.conflict(
        `Cannot modify or archive an ${bed.status} bed. Release stay or booking first.`
      );
    }

    let nextStatus = bed.status;
    let nextReason = bed.blocked_reason;
    if (status) {
      if (status === BedStatus.OCCUPIED || status === BedStatus.RESERVED) {
        throw ApiError.badRequest('Use Move-In or Bookings to occupy or reserve a bed.');
      }
      nextStatus = status;
      nextReason = status === BedStatus.BLOCKED ? (reason ?? null) : null;
    }
    const nextArchived = archived !== undefined && archived !== null ? archived : Boolean(bed.archived);

    await execute(
      'UPDATE beds SET status = ?, blocked_reason = ?, archived = ? WHERE id = ?',
      [nextStatus, nextReason, nextArchived, bedId],
      conn
    );

    return {
      id: Number(bed.id),
      bedLabel: bed.bed_label,
      status: nextStatus,
      archived: nextArchived,
    };
  });
}

export async function getBedMap(
  ownerId: number,
  propertyId: number | null,
  floorId: number | null
): Promise<BedMapPropertyDto[]> {
  let properties: PropertyRow[];
  if (propertyId !== null) {
    const p = await queryOne<PropertyRow>('SELECT * FROM properties WHERE id = ?', [propertyId]);
    if (!p) throw ApiError.notFound('Property not found');
    properties = [p];
  } else {
    properties = await query<PropertyRow>(
      'SELECT * FROM properties WHERE owner_id = ? AND archived = FALSE ORDER BY name ASC',
      [ownerId]
    );
  }

  const activeStays = await query<{
    stay_id: number;
    bed_id: number;
    resident_id: number;
    resident_name: string;
    monthly_rent: string | number;
    expected_move_out_date: string | null;
  }>(
    `SELECT s.id AS stay_id, s.bed_id, s.resident_id, r.full_name AS resident_name,
            s.monthly_rent, s.expected_move_out_date
     FROM stays s
     JOIN residents r ON s.resident_id = r.id
     JOIN beds b ON s.bed_id = b.id
     JOIN rooms rm ON b.room_id = rm.id
     JOIN floors fl ON rm.floor_id = fl.id
     WHERE s.status = ? AND (? IS NULL OR fl.property_id = ?)`,
    [StayStatus.ACTIVE, propertyId, propertyId]
  );
  const activeStayByBedId = new Map(activeStays.map((s) => [Number(s.bed_id), s]));

  const activeBookings = await query<{
    booking_id: number;
    bed_id: number;
    booking_number: string;
    resident_name: string;
    expected_move_in_date: string | null;
  }>(
    `SELECT bk.id AS booking_id, bk.bed_id, bk.booking_number, r.full_name AS resident_name,
            bk.expected_move_in_date
     FROM bookings bk
     JOIN residents r ON bk.resident_id = r.id
     JOIN beds b ON bk.bed_id = b.id
     JOIN rooms rm ON b.room_id = rm.id
     JOIN floors fl ON rm.floor_id = fl.id
     WHERE bk.status IN (?, ?) AND bk.bed_id IS NOT NULL AND (? IS NULL OR fl.property_id = ?)`,
    [BookingStatus.BOOKED, BookingStatus.CONFIRMED, propertyId, propertyId]
  );
  const activeBookingByBedId = new Map(activeBookings.map((bk) => [Number(bk.bed_id), bk]));

  const result: BedMapPropertyDto[] = [];
  for (const p of properties) {
    let floors = await query<FloorRow>(
      'SELECT * FROM floors WHERE property_id = ? AND archived = FALSE ORDER BY floor_number ASC',
      [p.id]
    );
    if (floorId !== null) {
      floors = floors.filter((f) => Number(f.id) === floorId);
    }

    const floorDtos: BedMapFloorDto[] = [];
    for (const f of floors) {
      const rooms = await query<RoomRow>(
        'SELECT * FROM rooms WHERE floor_id = ? AND archived = FALSE ORDER BY room_number ASC',
        [f.id]
      );
      const roomDtos: BedMapRoomDto[] = [];
      for (const r of rooms) {
        const beds = await query<BedRow>(
          'SELECT * FROM beds WHERE room_id = ? AND archived = FALSE ORDER BY bed_label ASC',
          [r.id]
        );
        const bedDtos: BedMapBedDto[] = beds.map((b) => {
          const active = activeStayByBedId.get(Number(b.id));
          const activeBk = activeBookingByBedId.get(Number(b.id));
          return {
            id: Number(b.id),
            bedLabel: b.bed_label,
            status: b.status,
            blockedReason: b.blocked_reason ?? null,
            archived: Boolean(b.archived),
            residentId: active ? Number(active.resident_id) : null,
            residentName: active ? active.resident_name : null,
            stayId: active ? Number(active.stay_id) : null,
            monthlyRent: active ? scaleMoney(active.monthly_rent) : scaleMoney(r.base_rent),
            expectedMoveOutDate: active ? normalizeDateValue(active.expected_move_out_date) : null,
            bookingId: activeBk ? Number(activeBk.booking_id) : null,
            bookingNumber: activeBk ? activeBk.booking_number : null,
            bookingResidentName: activeBk ? activeBk.resident_name : null,
            expectedMoveInDate: activeBk ? normalizeDateValue(activeBk.expected_move_in_date) : null,
          };
        });
        roomDtos.push({
          id: Number(r.id),
          roomNumber: r.room_number,
          sharingCapacity: Number(r.sharing_capacity),
          baseRent: scaleMoney(r.base_rent),
          amenities: r.amenities ?? null,
          archived: Boolean(r.archived),
          beds: bedDtos,
        });
      }
      floorDtos.push({
        id: Number(f.id),
        name: f.name,
        floorNumber: Number(f.floor_number),
        archived: Boolean(f.archived),
        rooms: roomDtos,
      });
    }
    result.push({
      id: Number(p.id),
      name: p.name,
      city: p.city,
      address: p.address,
      floors: floorDtos,
    });
  }
  return result;
}

export function previewCsvImport(csvContent: string): CsvImportPreview {
  const valid: Record<string, unknown>[] = [];
  const errors: CsvImportRowError[] = [];
  if (!csvContent || !csvContent.trim()) {
    return {
      totalRows: 0,
      validRows: 0,
      previewRows: [],
      errors: [{ rowNumber: 0, rawRow: '', error: 'CSV content is empty' }],
    };
  }
  const lines = csvContent.split(/\r?\n/);
  let rowNum = 0;
  for (const raw of lines) {
    if (!raw.trim()) continue;
    rowNum++;
    if (rowNum === 1 && raw.toLowerCase().includes('propertyname')) continue;
    const cols = raw.split(',');
    if (cols.length < 8) {
      errors.push({
        rowNumber: rowNum,
        rawRow: raw,
        error: 'Expected at least 8 columns: propertyName,city,address,floorName,floorNumber,roomNumber,sharingCapacity,baseRent,amenities',
      });
      continue;
    }
    const propName = cols[0].trim();
    const city = cols[1].trim();
    const address = cols[2].trim();
    const floorName = cols[3].trim();
    const floorNum = Number.parseInt(cols[4].trim(), 10);
    const roomNo = cols[5].trim();
    const cap = Number.parseInt(cols[6].trim(), 10);
    const rentRaw = Number(cols[7].trim());
    const amenities = cols.length > 8 ? cols[8].trim() : '';

    if (Number.isNaN(floorNum) || Number.isNaN(cap) || !Number.isFinite(rentRaw)) {
      errors.push({
        rowNumber: rowNum,
        rawRow: raw,
        error: 'Invalid number format in floorNumber, sharingCapacity, or baseRent',
      });
      continue;
    }
    const rent = scaleMoney(rentRaw);

    if (!propName || !city || !address || !floorName || !roomNo) {
      errors.push({
        rowNumber: rowNum,
        rawRow: raw,
        error: 'Missing required text fields (property, city, address, floor, or room)',
      });
      continue;
    }
    if (cap < 1 || cap > 20) {
      errors.push({
        rowNumber: rowNum,
        rawRow: raw,
        error: 'Sharing capacity must be between 1 and 20',
      });
      continue;
    }
    if (rent <= 0) {
      errors.push({
        rowNumber: rowNum,
        rawRow: raw,
        error: 'Base rent must be greater than 0',
      });
      continue;
    }

    valid.push({
      propertyName: propName,
      city,
      address,
      floorName,
      floorNumber: floorNum,
      roomNumber: roomNo,
      sharingCapacity: cap,
      baseRent: rent,
      amenities,
    });
  }

  return {
    totalRows: valid.length + errors.length,
    validRows: valid.length,
    previewRows: valid,
    errors,
  };
}

export async function commitCsvImport(ownerId: number, csvContent: string) {
  const parsed = previewCsvImport(csvContent);
  if (parsed.errors.length > 0) {
    throw ApiError.badRequest(
      `CSV contains ${parsed.errors.length} error(s). Fix them before importing.`
    );
  }
  if (parsed.previewRows.length === 0) {
    throw ApiError.badRequest('CSV contains no valid rows to import.');
  }

  return withTransaction(async (conn) => {
    const existingProps = await query<PropertyRow>(
      'SELECT * FROM properties WHERE owner_id = ? ORDER BY name ASC',
      [ownerId],
      conn
    );
    const propCache = new Map<string, number>();
    for (const p of existingProps) {
      propCache.set(p.name.toLowerCase(), Number(p.id));
    }
    const floorCache = new Map<string, number>();
    let roomsCreated = 0;

    for (const row of parsed.previewRows) {
      const propName = String(row.propertyName);
      let propId = propCache.get(propName.toLowerCase());
      if (!propId) {
        const res = await execute(
          `INSERT INTO properties (owner_id, name, city, address, state, property_type)
           VALUES (?, ?, ?, ?, 'Karnataka', 'PG')`,
          [ownerId, propName, String(row.city), String(row.address)],
          conn
        );
        propId = res.insertId;
        propCache.set(propName.toLowerCase(), propId);
      }

      const floorNum = Number(row.floorNumber);
      const fKey = `${propId}:${floorNum}`;
      let floorId = floorCache.get(fKey);
      if (!floorId) {
        const existingFloor = await queryOne<FloorRow>(
          'SELECT * FROM floors WHERE property_id = ? AND floor_number = ?',
          [propId, floorNum],
          conn
        );
        if (existingFloor) {
          floorId = Number(existingFloor.id);
        } else {
          const res = await execute(
            'INSERT INTO floors (property_id, name, floor_number) VALUES (?, ?, ?)',
            [propId, String(row.floorName), floorNum],
            conn
          );
          floorId = res.insertId;
        }
        floorCache.set(fKey, floorId);
      }

      const roomNo = String(row.roomNumber);
      const existingRoom = await queryOne<RoomRow>(
        'SELECT id FROM rooms WHERE floor_id = ? AND LOWER(room_number) = LOWER(?)',
        [floorId, roomNo],
        conn
      );
      if (!existingRoom) {
        await createRoom(
          floorId,
          roomNo,
          Number(row.sharingCapacity),
          Number(row.baseRent),
          String(row.amenities ?? ''),
          true,
          conn
        );
        roomsCreated++;
      }
    }

    return {
      importedRooms: roomsCreated,
      totalRows: parsed.totalRows,
    };
  });
}
