import React from 'react';
import {
  Building2,
  Layers,
  Copy,
  Plus,
  DoorOpen,
  Settings2,
  BedDouble,
  Ban,
  CheckCircle2,
} from 'lucide-react';
import { formatDisplayDate, formatINR, formatShortDate } from '@/utils';
import { Button, Card } from '@/components/ui';

export interface BedMapViewProps {
  bedMap: any[];
  onAddFloor: (propertyId: number) => void;
  onDuplicateFloor: (floor: { id: number; name: string; floorNumber: number }) => void;
  onBulkAddRooms: (floor: { id: number; floorNumber: number; roomCount: number }) => void;
  onAddRoom: (floorId: number) => void;
  onEditRoomCapacity: (room: {
    roomId: number;
    roomNumber: string;
    sharingCapacity: number;
    baseRent: number;
    amenities: string;
  }) => void;
  onDuplicateRoom: (room: { roomId: number; roomNumber: string }) => void;
  onAddBed: (roomId: number) => void;
  onToggleBedBlock: (payload: { bedId: number; status: string; reason?: string }) => void;
}

export function BedMapView({
  bedMap,
  onAddFloor,
  onDuplicateFloor,
  onBulkAddRooms,
  onAddRoom,
  onEditRoomCapacity,
  onDuplicateRoom,
  onAddBed,
  onToggleBedBlock,
}: BedMapViewProps) {
  return (
    <div className="space-y-6">
      {bedMap.map((prop: any) => (
        <Card key={prop.id} padding="none" className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center gap-3">
              <Building2 className="h-5 w-5 text-brand-600" aria-hidden="true" />
              <div>
                <h2 className="font-semibold text-slate-900 dark:text-white">{prop.name}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {prop.address}, {prop.city}
                </p>
              </div>
            </div>
            <Button
              size="xs"
              variant="secondary"
              onClick={() => onAddFloor(prop.id)}
              leftIcon={<Layers className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Add Floor
            </Button>
          </div>

          <div className="divide-y divide-slate-200 p-5 dark:divide-slate-800">
            {prop.floors.length === 0 && (
              <p className="py-4 text-sm text-slate-500">No floors added yet.</p>
            )}
            {prop.floors.map((floor: any) => (
              <div key={floor.id} className="py-4 first:pt-0 last:pb-0">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {floor.name}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      (Floor #{floor.floorNumber})
                    </span>
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() =>
                        onDuplicateFloor({
                          id: floor.id,
                          name: `Floor ${floor.floorNumber + 1}`,
                          floorNumber: floor.floorNumber + 1,
                        })
                      }
                      leftIcon={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Duplicate Floor
                    </Button>
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() =>
                        onBulkAddRooms({
                          id: floor.id,
                          floorNumber: floor.floorNumber,
                          roomCount: floor.rooms.length,
                        })
                      }
                      leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Bulk Add Rooms
                    </Button>
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => onAddRoom(floor.id)}
                      leftIcon={<DoorOpen className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Add Room
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {floor.rooms.map((room: any) => (
                    <div
                      key={room.id}
                      className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                    >
                      <div className="mb-3 flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            Room {room.roomNumber}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {room.sharingCapacity}-Sharing • {formatINR(room.baseRent)}/mo
                          </div>
                          {room.amenities && (
                            <div className="mt-1 text-[11px] text-slate-400">{room.amenities}</div>
                          )}
                        </div>
                        <div className="flex gap-1">
                          <button
                            onClick={() =>
                              onEditRoomCapacity({
                                roomId: room.id,
                                roomNumber: room.roomNumber,
                                sharingCapacity: room.sharingCapacity,
                                baseRent: room.baseRent,
                                amenities: room.amenities || '',
                              })
                            }
                            title="Adjust sharing capacity / rent"
                            className="rounded-md bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                          >
                            <Settings2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() =>
                              onDuplicateRoom({
                                roomId: room.id,
                                roomNumber: room.roomNumber,
                              })
                            }
                            title="Duplicate room"
                            className="rounded-md bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => onAddBed(room.id)}
                            className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                          >
                            + Bed
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {room.beds.map((bed: any) => {
                          const isAvail = bed.status === 'AVAILABLE';
                          const isRes = bed.status === 'RESERVED';
                          const isOcc = bed.status === 'OCCUPIED';
                          const bgCls = isAvail
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                            : isRes
                            ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                            : isOcc
                            ? 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200'
                            : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';

                          return (
                            <div key={bed.id} className={`rounded-lg border p-2.5 transition ${bgCls}`}>
                              <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1 text-xs font-bold">
                                  <BedDouble className="h-3.5 w-3.5" /> {bed.bedLabel}
                                </span>
                                {!isOcc && !isRes && (
                                  <button
                                    onClick={() =>
                                      onToggleBedBlock({
                                        bedId: bed.id,
                                        status: isAvail ? 'BLOCKED' : 'AVAILABLE',
                                        reason: isAvail ? 'Maintenance / Hold' : undefined,
                                      })
                                    }
                                    title={isAvail ? 'Block bed' : 'Unblock bed'}
                                    className="rounded p-0.5 opacity-70 hover:opacity-100"
                                  >
                                    {isAvail ? (
                                      <Ban className="h-3.5 w-3.5" />
                                    ) : (
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                )}
                              </div>
                              {isOcc && (
                                <div className="mt-1 space-y-0.5">
                                  <div className="truncate text-xs font-medium">
                                    {bed.residentName}
                                  </div>
                                  {bed.expectedMoveOutDate && (
                                    <div className="inline-block rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 dark:bg-amber-900/70 dark:text-amber-200">
                                      Leaving {formatShortDate(bed.expectedMoveOutDate)}
                                    </div>
                                  )}
                                </div>
                              )}
                              {isRes && (
                                <div className="mt-1 text-[11px] font-medium leading-tight">
                                  Booked: {bed.bookingResidentName} — Arrives{' '}
                                  {formatDisplayDate(bed.expectedMoveInDate)}
                                </div>
                              )}
                              {isAvail && <div className="mt-1 text-xs font-medium">Available</div>}
                              {!isOcc && !isRes && !isAvail && (
                                <div className="mt-1 truncate text-xs">
                                  {bed.blockedReason || 'Blocked'}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}
