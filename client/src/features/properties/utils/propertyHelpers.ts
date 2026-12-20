import { formatINR } from '@/utils';

export function flattenBedMap(bedMap: any[]) {
  const list: any[] = [];
  bedMap.forEach((p: any) =>
    p.floors.forEach((f: any) =>
      f.rooms.forEach((r: any) =>
        r.beds.forEach((b: any) => {
          list.push({
            ...b,
            propertyName: p.name,
            floorName: f.name,
            roomNumber: r.roomNumber,
            sharingCapacity: r.sharingCapacity,
          });
        })
      )
    )
  );
  return list;
}

export function extractRoomsFromBedMap(bedMap: any[]) {
  const rooms: { id: number; label: string }[] = [];
  bedMap.forEach((p: any) =>
    p.floors.forEach((f: any) =>
      f.rooms.forEach((r: any) =>
        rooms.push({
          id: r.id,
          label: `${p.name} • ${f.name} • Room ${r.roomNumber}`,
        })
      )
    )
  );
  return rooms;
}

export function extractAvailableBeds(
  bedMap: any[],
  options?: { includeReservedBedId?: number | null; detailedLabel?: boolean }
) {
  const availableBeds: { id: number; label: string; baseRent: number }[] = [];
  bedMap.forEach((p: any) =>
    p.floors.forEach((f: any) =>
      f.rooms.forEach((r: any) =>
        r.beds.forEach((b: any) => {
          const isIncluded =
            b.status === 'AVAILABLE' ||
            (options?.includeReservedBedId != null && b.id === options.includeReservedBedId);
          if (!isIncluded) return;

          const label = options?.detailedLabel
            ? `${p.name} • ${f.name} • Room ${r.roomNumber} • Bed ${b.bedLabel} (${formatINR(r.baseRent)})${
                b.status === 'RESERVED' ? ' [Reserved for Booking]' : ''
              }`
            : `${b.bedLabel}, Room ${r.roomNumber}, ${formatINR(r.baseRent)} (${p.name})`;

          availableBeds.push({
            id: b.id,
            label,
            baseRent: r.baseRent,
          });
        })
      )
    )
  );
  return availableBeds;
}
