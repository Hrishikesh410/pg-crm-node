import React, { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Plus, Sparkles, Upload, Table as TableIcon, LayoutGrid } from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { formatDisplayDate, formatINR, formatShortDate } from '@/utils';
import { Badge, Banner, Button, Card, Input, LoadingState, Modal, Select } from '@/components/ui';
import { DataTable, EmptyState, ErrorState, PageHeader, type Column } from '@/components/shared';
import { useAppConfig } from '@/contexts';
import { propertyService } from '../services/propertyService';
import { useBedMap, useInvalidateProperties, usePropertiesList } from '../hooks/useProperties';
import { flattenBedMap } from '../utils/propertyHelpers';
import { BedMapView } from '../components/BedMapView';
import { QuickSetupWizardModal } from '../components/QuickSetupWizardModal';
import { CsvImportModal } from '../components/CsvImportModal';

export function PropertiesPage() {
  const { config } = useAppConfig();
  const invalidateAll = useInvalidateProperties();

  const [viewMode, setViewMode] = useState<'map' | 'table'>('map');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');
  const [selectedFloorId, setSelectedFloorId] = useState<string>('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Modals
  const [propModal, setPropModal] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [floorModal, setFloorModal] = useState<number | null>(null);
  const [dupFloorModal, setDupFloorModal] = useState<{
    id: number;
    name: string;
    floorNumber: number;
  } | null>(null);
  const [roomModal, setRoomModal] = useState<number | null>(null);
  const [bulkRoomModal, setBulkRoomModal] = useState<{
    floorId: number;
    floorNumber: number;
  } | null>(null);
  const [dupRoomModal, setDupRoomModal] = useState<{
    roomId: number;
    roomNumber: string;
  } | null>(null);
  const [capModal, setCapModal] = useState<{
    roomId: number;
    roomNumber: string;
    sharingCapacity: number;
    baseRent: number;
    amenities: string;
  } | null>(null);
  const [bedModal, setBedModal] = useState<number | null>(null);

  // Forms
  const [propForm, setPropForm] = useState({
    name: '',
    address: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '',
    propertyType: 'PG',
    contactPhone: '',
  });
  const [floorForm, setFloorForm] = useState({ name: 'First Floor', floorNumber: 1 });
  const [roomForm, setRoomForm] = useState({
    roomNumber: '',
    sharingCapacity: 2,
    baseRent: '12000',
    amenities: 'AC, Wi-Fi, Wardrobe',
  });
  const [bulkForm, setBulkForm] = useState({
    prefix: '',
    startNumber: 101,
    count: 4,
    sharingCapacity: 2,
    baseRent: '12000',
    amenities: 'Wi-Fi, Wardrobe',
  });
  const [dupRoomNo, setDupRoomNo] = useState('');
  const [bedLabel, setBedLabel] = useState('');

  const { data: properties = [] } = usePropertiesList();
  const { data: bedMap = [], isLoading, error, refetch } = useBedMap(
    selectedPropertyId,
    selectedFloorId
  );

  const createProperty = useMutation({
    mutationFn: () => propertyService.createProperty(propForm),
    onSuccess: () => {
      invalidateAll();
      setPropModal(false);
      setBanner({ type: 'success', msg: 'Property created successfully.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const createFloor = useMutation({
    mutationFn: () => propertyService.createFloor(floorModal!, floorForm),
    onSuccess: () => {
      invalidateAll();
      setFloorModal(null);
      setBanner({ type: 'success', msg: 'Floor added.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const duplicateFloor = useMutation({
    mutationFn: () =>
      propertyService.duplicateFloor(dupFloorModal!.id, {
        name: dupFloorModal!.name,
        floorNumber: dupFloorModal!.floorNumber,
      }),
    onSuccess: (data) => {
      invalidateAll();
      setDupFloorModal(null);
      setBanner({
        type: 'success',
        msg: `Floor duplicated with ${data.roomsCopied} room(s) & auto-beds.`,
      });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const createRoom = useMutation({
    mutationFn: () =>
      propertyService.createRoom(roomModal!, {
        ...roomForm,
        baseRent: Number(roomForm.baseRent),
        autoCreateBeds: true,
      }),
    onSuccess: () => {
      invalidateAll();
      setRoomModal(null);
      setBanner({ type: 'success', msg: 'Room added with auto-created beds.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const bulkAddRooms = useMutation({
    mutationFn: () =>
      propertyService.bulkCreateRooms(bulkRoomModal!.floorId, {
        ...bulkForm,
        baseRent: Number(bulkForm.baseRent),
      }),
    onSuccess: (data) => {
      invalidateAll();
      setBulkRoomModal(null);
      setBanner({ type: 'success', msg: `Added ${data.length} rooms with auto-created beds.` });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const duplicateRoom = useMutation({
    mutationFn: () => propertyService.duplicateRoom(dupRoomModal!.roomId, dupRoomNo),
    onSuccess: () => {
      invalidateAll();
      setDupRoomModal(null);
      setDupRoomNo('');
      setBanner({ type: 'success', msg: 'Room duplicated with auto-created beds.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const updateCapacity = useMutation({
    mutationFn: () =>
      propertyService.updateRoomCapacity(capModal!.roomId, {
        sharingCapacity: capModal!.sharingCapacity,
        baseRent: capModal!.baseRent,
        amenities: capModal!.amenities,
      }),
    onSuccess: () => {
      invalidateAll();
      setCapModal(null);
      setBanner({ type: 'success', msg: 'Room capacity and beds updated.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const createBed = useMutation({
    mutationFn: () => propertyService.createBed(bedModal!, bedLabel),
    onSuccess: () => {
      invalidateAll();
      setBedModal(null);
      setBedLabel('');
      setBanner({ type: 'success', msg: 'Bed added.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const toggleBedBlock = useMutation({
    mutationFn: ({ bedId, status, reason }: { bedId: number; status: string; reason?: string }) =>
      propertyService.updateBedStatus(bedId, { status, reason }),
    onSuccess: () => {
      invalidateAll();
      setBanner({ type: 'success', msg: 'Bed status updated.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const flatBeds = useMemo(() => flattenBedMap(bedMap), [bedMap]);

  const bedColumns: Column<any>[] = [
    {
      key: 'property',
      header: 'Property',
      sortable: true,
      sortValue: (r) => r.propertyName,
      csvValue: (r) => r.propertyName,
      render: (r) => <span className="font-medium">{r.propertyName}</span>,
    },
    {
      key: 'room',
      header: 'Floor / Room',
      sortable: true,
      sortValue: (r) => `${r.floorName}-${r.roomNumber}`,
      csvValue: (r) => `${r.floorName} / ${r.roomNumber}`,
      render: (r) => (
        <span>
          {r.floorName} • Room {r.roomNumber}
        </span>
      ),
    },
    {
      key: 'bed',
      header: 'Bed',
      sortable: true,
      sortValue: (r) => r.bedLabel,
      csvValue: (r) => r.bedLabel,
      render: (r) => <span className="font-mono font-semibold">{r.bedLabel}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      csvValue: (r) => r.status,
      render: (r) => <Badge status={r.status} />,
    },
    {
      key: 'occupant',
      header: 'Resident / Booking',
      sortable: true,
      sortValue: (r) => r.residentName || r.bookingResidentName || '',
      csvValue: (r) =>
        r.residentName || (r.bookingResidentName ? `Booked: ${r.bookingResidentName}` : ''),
      render: (r) =>
        r.status === 'OCCUPIED' ? (
          <div>
            <div className="font-medium">{r.residentName}</div>
            {r.expectedMoveOutDate && (
              <div className="text-[11px] text-amber-600">
                Leaving {formatShortDate(r.expectedMoveOutDate)}
              </div>
            )}
          </div>
        ) : r.status === 'RESERVED' ? (
          <div className="text-xs text-amber-700 dark:text-amber-300">
            Booked: {r.bookingResidentName} — Arrives {formatDisplayDate(r.expectedMoveInDate)}
          </div>
        ) : (
          <span className="text-slate-400">{r.blockedReason || '—'}</span>
        ),
    },
    {
      key: 'rent',
      header: 'Rent',
      align: 'right',
      sortable: true,
      sortValue: (r) => Number(r.monthlyRent || 0),
      csvValue: (r) => r.monthlyRent,
      render: (r) => <span className="font-semibold">{formatINR(r.monthlyRent)}</span>,
    },
  ];

  const activeProp = bedMap.find((p: any) => String(p.id) === selectedPropertyId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Properties & Visual Bed Map"
        subtitle="Fast property setup, live 4-state bed map, notice tracking & CSV import"
        actions={
          <>
            <Button
              onClick={() => setQuickOpen(true)}
              leftIcon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
            >
              Quick Setup
            </Button>
            <Button
              variant="secondary"
              onClick={() => setCsvOpen(true)}
              leftIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
            >
              Import CSV
            </Button>
            <Button
              variant="secondary"
              onClick={() => setPropModal(true)}
              leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
            >
              Add Property
            </Button>
          </>
        }
      />

      {banner && <Banner type={banner.type} message={banner.msg} onClose={() => setBanner(null)} />}

      {/* Filters + 4-State Legend + View Toggle */}
      <Card
        padding="sm"
        className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4"
      >
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Select
            aria-label="Filter by property"
            value={selectedPropertyId}
            onChange={(e) => {
              setSelectedPropertyId(e.target.value);
              setSelectedFloorId('');
            }}
            placeholderOption="All Properties"
            options={properties.map((p: any) => ({
              value: p.id,
              label: `${p.name} (${p.occupiedBeds}/${p.totalBeds} occ • ${p.reservedBeds} res)`,
            }))}
            containerClassName="w-full sm:w-auto"
          />
          {activeProp && (
            <Select
              aria-label="Filter by floor"
              value={selectedFloorId}
              onChange={(e) => setSelectedFloorId(e.target.value)}
              placeholderOption="All Floors"
              options={activeProp.floors.map((f: any) => ({ value: f.id, label: f.name }))}
              containerClassName="w-full sm:w-auto"
            />
          )}
          <div className="inline-flex w-full rounded-button border border-theme-border p-0.5 sm:w-auto">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:flex-initial ${
                viewMode === 'map'
                  ? 'bg-brand-500 text-white'
                  : 'text-slate-600 hover:bg-surface-muted dark:text-slate-300'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" /> Bed Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:flex-initial ${
                viewMode === 'table'
                  ? 'bg-brand-500 text-white'
                  : 'text-slate-600 hover:bg-surface-muted dark:text-slate-300'
              }`}
            >
              <TableIcon className="h-3.5 w-3.5" aria-hidden="true" /> Table View
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-emerald-500" aria-hidden="true" /> Available
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-amber-500" aria-hidden="true" /> Reserved
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-sky-500" aria-hidden="true" /> Occupied
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-slate-400" aria-hidden="true" /> Blocked
          </span>
        </div>
      </Card>

      {isLoading && <LoadingState message="Loading properties & beds..." />}
      {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}
      {!isLoading && !error && bedMap.length === 0 && (
        <EmptyState
          title="No properties yet"
          description="Use Quick Setup to create your property, floors, rooms, and auto-generated beds in seconds."
          action={
            <Button
              onClick={() => setQuickOpen(true)}
              leftIcon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
            >
              Launch Quick Setup
            </Button>
          }
        />
      )}

      {/* Table View */}
      {!isLoading && viewMode === 'table' && flatBeds.length > 0 && (
        <DataTable
          data={flatBeds}
          columns={bedColumns}
          rowKey={(b) => b.id}
          searchPlaceholder="Search property, room, bed, resident..."
          searchFilter={(b, q) =>
            `${b.propertyName} ${b.floorName} ${b.roomNumber} ${b.bedLabel} ${b.residentName || ''} ${b.bookingResidentName || ''} ${b.status}`
              .toLowerCase()
              .includes(q)
          }
          csvFilename={`${config.exportPrefix}-properties-beds.csv`}
          renderMobileCard={(b) => (
            <Card padding="sm" className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  {b.propertyName} • Room {b.roomNumber} / {b.bedLabel}
                </span>
                <Badge status={b.status} />
              </div>
              <div className="text-xs text-slate-500">
                {b.status === 'OCCUPIED'
                  ? `${b.residentName}${b.expectedMoveOutDate ? ` • Leaving ${formatShortDate(b.expectedMoveOutDate)}` : ''}`
                  : b.status === 'RESERVED'
                  ? `Booked: ${b.bookingResidentName} — Arrives ${formatDisplayDate(b.expectedMoveInDate)}`
                  : b.status}
              </div>
              <div className="text-xs font-semibold text-brand-600">
                {formatINR(b.monthlyRent)} / mo
              </div>
            </Card>
          )}
        />
      )}

      {/* Visual Bed Map View */}
      {!isLoading && viewMode === 'map' && (
        <BedMapView
          bedMap={bedMap}
          onAddFloor={(id) => setFloorModal(id)}
          onDuplicateFloor={(floor) => setDupFloorModal(floor)}
          onBulkAddRooms={(floor) => {
            setBulkForm({
              prefix: '',
              startNumber: floor.floorNumber * 100 + floor.roomCount + 1,
              count: 3,
              sharingCapacity: 2,
              baseRent: '12000',
              amenities: 'Wi-Fi, Wardrobe',
            });
            setBulkRoomModal({ floorId: floor.id, floorNumber: floor.floorNumber });
          }}
          onAddRoom={(floorId) => setRoomModal(floorId)}
          onEditRoomCapacity={(room) => setCapModal(room)}
          onDuplicateRoom={(room) => {
            setDupRoomModal(room);
            setDupRoomNo(`${room.roomNumber}-COPY`);
          }}
          onAddBed={(roomId) => setBedModal(roomId)}
          onToggleBedBlock={(payload) => toggleBedBlock.mutate(payload)}
        />
      )}

      {/* Quick Setup Wizard Modal */}
      <QuickSetupWizardModal
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        onSuccess={(msg) => {
          invalidateAll();
          setBanner({ type: 'success', msg });
        }}
        onError={(msg) => setBanner({ type: 'error', msg })}
      />

      {/* CSV Import Modal */}
      <CsvImportModal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        onSuccess={(msg) => {
          invalidateAll();
          setBanner({ type: 'success', msg });
        }}
        onError={(msg) => setBanner({ type: 'error', msg })}
      />

      {/* Action Modals */}
      <Modal open={propModal} onClose={() => setPropModal(false)} title="Add Property">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createProperty.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Property Name"
            required
            placeholder="e.g., Koramangala Heights"
            value={propForm.name}
            onChange={(e) => setPropForm({ ...propForm, name: e.target.value })}
          />
          <Input
            label="Address"
            required
            placeholder="e.g., 4th Block, 80 Feet Rd"
            value={propForm.address}
            onChange={(e) => setPropForm({ ...propForm, address: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="City"
              required
              value={propForm.city}
              onChange={(e) => setPropForm({ ...propForm, city: e.target.value })}
            />
            <Input
              label="State"
              required
              value={propForm.state}
              onChange={(e) => setPropForm({ ...propForm, state: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setPropModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createProperty.isPending}>
              Save Property
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={floorModal !== null} onClose={() => setFloorModal(null)} title="Add Floor">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createFloor.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Floor Name"
            required
            placeholder="e.g., Second Floor"
            value={floorForm.name}
            onChange={(e) => setFloorForm({ ...floorForm, name: e.target.value })}
          />
          <Input
            label="Floor Number"
            required
            type="number"
            value={floorForm.floorNumber}
            onChange={(e) => setFloorForm({ ...floorForm, floorNumber: Number(e.target.value) })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFloorModal(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={createFloor.isPending}>
              Add Floor
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={dupFloorModal !== null}
        onClose={() => setDupFloorModal(null)}
        title="Duplicate Floor"
      >
        {dupFloorModal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              duplicateFloor.mutate();
            }}
            className="space-y-3"
          >
            <p className="text-xs text-slate-500">
              Copies all rooms, sharing capacities, rents, amenities, and auto-creates beds on the
              new floor.
            </p>
            <Input
              label="New Floor Name"
              required
              value={dupFloorModal.name}
              onChange={(e) => setDupFloorModal({ ...dupFloorModal, name: e.target.value })}
            />
            <Input
              label="New Floor Number"
              required
              type="number"
              value={dupFloorModal.floorNumber}
              onChange={(e) =>
                setDupFloorModal({ ...dupFloorModal, floorNumber: Number(e.target.value) })
              }
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setDupFloorModal(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={duplicateFloor.isPending}>
                Duplicate Floor
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={roomModal !== null}
        onClose={() => setRoomModal(null)}
        title="Add Room (Auto-Creates Beds)"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createRoom.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Room Number"
            required
            placeholder="e.g., 101"
            value={roomForm.roomNumber}
            onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Sharing Capacity"
              required
              type="number"
              min={1}
              max={20}
              value={roomForm.sharingCapacity}
              onChange={(e) =>
                setRoomForm({ ...roomForm, sharingCapacity: Number(e.target.value) })
              }
              hint={`Auto-creates ${roomForm.sharingCapacity} bed(s)`}
            />
            <Input
              label="Base Rent (₹)"
              required
              type="number"
              min={1}
              value={roomForm.baseRent}
              onChange={(e) => setRoomForm({ ...roomForm, baseRent: e.target.value })}
            />
          </div>
          <Input
            label="Amenities"
            placeholder="AC, Wi-Fi, Balcony"
            value={roomForm.amenities}
            onChange={(e) => setRoomForm({ ...roomForm, amenities: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setRoomModal(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={createRoom.isPending}>
              Add Room
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={bulkRoomModal !== null}
        onClose={() => setBulkRoomModal(null)}
        title="Bulk Add Rooms to Floor"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            bulkAddRooms.mutate();
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="Prefix"
              placeholder="e.g., A-"
              value={bulkForm.prefix}
              onChange={(e) => setBulkForm({ ...bulkForm, prefix: e.target.value })}
            />
            <Input
              label="Start #"
              required
              type="number"
              value={bulkForm.startNumber}
              onChange={(e) => setBulkForm({ ...bulkForm, startNumber: Number(e.target.value) })}
            />
            <Input
              label="Count"
              required
              type="number"
              min={1}
              max={50}
              value={bulkForm.count}
              onChange={(e) => setBulkForm({ ...bulkForm, count: Number(e.target.value) })}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Sharing Capacity"
              required
              type="number"
              min={1}
              max={20}
              value={bulkForm.sharingCapacity}
              onChange={(e) =>
                setBulkForm({ ...bulkForm, sharingCapacity: Number(e.target.value) })
              }
            />
            <Input
              label="Base Rent (₹)"
              required
              type="number"
              min={1}
              value={bulkForm.baseRent}
              onChange={(e) => setBulkForm({ ...bulkForm, baseRent: e.target.value })}
            />
          </div>
          <Input
            label="Amenities"
            value={bulkForm.amenities}
            onChange={(e) => setBulkForm({ ...bulkForm, amenities: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setBulkRoomModal(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={bulkAddRooms.isPending}>
              Create {bulkForm.count} Rooms
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={dupRoomModal !== null}
        onClose={() => setDupRoomModal(null)}
        title={`Duplicate Room ${dupRoomModal?.roomNumber}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            duplicateRoom.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="New Room Number"
            required
            placeholder="e.g., 105"
            value={dupRoomNo}
            onChange={(e) => setDupRoomNo(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setDupRoomModal(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={duplicateRoom.isPending}>
              Duplicate Room
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={capModal !== null}
        onClose={() => setCapModal(null)}
        title={`Update Room ${capModal?.roomNumber} Capacity`}
      >
        {capModal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateCapacity.mutate();
            }}
            className="space-y-3"
          >
            <p className="text-xs text-slate-500">
              Increasing capacity auto-creates new beds. Decreasing capacity is allowed only if
              extra beds are Available.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Sharing Capacity"
                required
                type="number"
                min={1}
                max={20}
                value={capModal.sharingCapacity}
                onChange={(e) =>
                  setCapModal({ ...capModal, sharingCapacity: Number(e.target.value) })
                }
              />
              <Input
                label="Base Rent (₹)"
                required
                type="number"
                min={1}
                value={capModal.baseRent}
                onChange={(e) => setCapModal({ ...capModal, baseRent: Number(e.target.value) })}
              />
            </div>
            <Input
              label="Amenities"
              value={capModal.amenities}
              onChange={(e) => setCapModal({ ...capModal, amenities: e.target.value })}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setCapModal(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={updateCapacity.isPending}>
                Update Room
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={bedModal !== null} onClose={() => setBedModal(null)} title="Add Bed">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createBed.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Bed Label"
            required
            placeholder="e.g., 101-C"
            value={bedLabel}
            onChange={(e) => setBedLabel(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setBedModal(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={createBed.isPending}>
              Add Bed
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
