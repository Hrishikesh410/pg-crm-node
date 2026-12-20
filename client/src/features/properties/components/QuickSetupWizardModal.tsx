import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, Input, Modal, Select } from '@/components/ui';
import { getErrorMessage } from '@/services/api';
import { propertyService } from '../services/propertyService';

export interface QuickSetupWizardModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

const initialProp = {
  name: '',
  address: '',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '',
  propertyType: 'PG',
  contactPhone: '',
};

const initialGen = {
  floorCount: 2,
  roomsPerFloor: 3,
  sharingCapacity: 2,
  baseRent: '12000',
  amenities: 'AC, Wi-Fi, Wardrobe',
};

export function QuickSetupWizardModal({
  open,
  onClose,
  onSuccess,
  onError,
}: QuickSetupWizardModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [qsProp, setQsProp] = useState(initialProp);
  const [qsGen, setQsGen] = useState(initialGen);
  const [qsFloors, setQsFloors] = useState<any[]>([]);

  useEffect(() => {
    if (open) {
      setStep(1);
    }
  }, [open]);

  const buildQuickPreview = () => {
    const floors = [];
    for (let f = 1; f <= qsGen.floorCount; f++) {
      const rooms = [];
      for (let r = 1; r <= qsGen.roomsPerFloor; r++) {
        rooms.push({
          roomNumber: `${f}${String(r).padStart(2, '0')}`,
          sharingCapacity: qsGen.sharingCapacity,
          baseRent: Number(qsGen.baseRent),
          amenities: qsGen.amenities,
        });
      }
      floors.push({ name: `Floor ${f}`, floorNumber: f, rooms });
    }
    setQsFloors(floors);
    setStep(2);
  };

  const quickSetupMut = useMutation({
    mutationFn: () => propertyService.quickSetup({ ...qsProp, floors: qsFloors }),
    onSuccess: (data) => {
      setStep(1);
      setQsProp(initialProp);
      onClose();
      onSuccess(
        `Quick Setup complete: ${data.name} created with ${data.totalBeds} beds in one transaction.`
      );
    },
    onError: (e) => onError(getErrorMessage(e)),
  });

  return (
    <Modal open={open} onClose={onClose} title="Quick Setup Wizard (One Transaction)" wide>
      {step === 1 ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            buildQuickPreview();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Property Name"
              required
              placeholder="e.g., Sunrise Co-Living"
              value={qsProp.name}
              onChange={(e) => setQsProp({ ...qsProp, name: e.target.value })}
            />
            <Select
              label="Type"
              value={qsProp.propertyType}
              onChange={(e) => setQsProp({ ...qsProp, propertyType: e.target.value })}
              options={[
                { value: 'PG', label: 'PG' },
                { value: 'CO_LIVING', label: 'Co-Living' },
                { value: 'HOSTEL', label: 'Hostel' },
              ]}
            />
            <Input
              label="Address"
              required
              placeholder="e.g., 100 Feet Road, Indiranagar"
              value={qsProp.address}
              onChange={(e) => setQsProp({ ...qsProp, address: e.target.value })}
              containerClassName="sm:col-span-2"
            />
            <Input
              label="City"
              required
              placeholder="Bengaluru"
              value={qsProp.city}
              onChange={(e) => setQsProp({ ...qsProp, city: e.target.value })}
            />
            <Input
              label="State"
              required
              placeholder="Karnataka"
              value={qsProp.state}
              onChange={(e) => setQsProp({ ...qsProp, state: e.target.value })}
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              Layout Defaults (Editable in Next Step)
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Input
                label="Floors"
                required
                type="number"
                min={1}
                max={15}
                value={qsGen.floorCount}
                onChange={(e) => setQsGen({ ...qsGen, floorCount: Number(e.target.value) })}
              />
              <Input
                label="Rooms / Floor"
                required
                type="number"
                min={1}
                max={30}
                value={qsGen.roomsPerFloor}
                onChange={(e) => setQsGen({ ...qsGen, roomsPerFloor: Number(e.target.value) })}
              />
              <Input
                label="Sharing Capacity"
                required
                type="number"
                min={1}
                max={10}
                value={qsGen.sharingCapacity}
                onChange={(e) => setQsGen({ ...qsGen, sharingCapacity: Number(e.target.value) })}
              />
              <Input
                label="Base Rent (₹)"
                required
                type="number"
                min={1}
                value={qsGen.baseRent}
                onChange={(e) => setQsGen({ ...qsGen, baseRent: e.target.value })}
              />
            </div>
            <Input
              label="Default Amenities"
              placeholder="AC, Wi-Fi, Wardrobe"
              value={qsGen.amenities}
              onChange={(e) => setQsGen({ ...qsGen, amenities: e.target.value })}
              containerClassName="mt-3"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Preview Layout →</Button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            Edit any room number, sharing capacity, or rent below. Beds (e.g., 101-A, 101-B) are
            auto-created from capacity in one atomic transaction.
          </p>
          <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
            {qsFloors.map((fl, fi) => (
              <div
                key={fi}
                className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"
              >
                <div className="mb-2 text-xs font-semibold">
                  {fl.name} (Floor #{fl.floorNumber})
                </div>
                <div className="space-y-2">
                  {fl.rooms.map((rm: any, ri: number) => (
                    <div key={ri} className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      <Input
                        aria-label={`Floor ${fl.floorNumber} room number`}
                        className="py-1"
                        value={rm.roomNumber}
                        onChange={(e) => {
                          const copy = [...qsFloors];
                          copy[fi].rooms[ri].roomNumber = e.target.value;
                          setQsFloors(copy);
                        }}
                      />
                      <Input
                        aria-label={`Room ${rm.roomNumber} sharing capacity`}
                        type="number"
                        min={1}
                        max={10}
                        className="py-1"
                        value={rm.sharingCapacity}
                        onChange={(e) => {
                          const copy = [...qsFloors];
                          copy[fi].rooms[ri].sharingCapacity = Number(e.target.value);
                          setQsFloors(copy);
                        }}
                      />
                      <Input
                        aria-label={`Room ${rm.roomNumber} base rent`}
                        type="number"
                        min={1}
                        className="py-1"
                        value={rm.baseRent}
                        onChange={(e) => {
                          const copy = [...qsFloors];
                          copy[fi].rooms[ri].baseRent = Number(e.target.value);
                          setQsFloors(copy);
                        }}
                      />
                      <span className="self-center text-[11px] font-medium text-brand-600">
                        {rm.sharingCapacity} bed(s): {rm.roomNumber}-A
                        {rm.sharingCapacity > 1
                          ? `..${String.fromCharCode(64 + rm.sharingCapacity)}`
                          : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-between">
            <Button variant="secondary" onClick={() => setStep(1)}>
              ← Back
            </Button>
            <Button onClick={() => quickSetupMut.mutate()} loading={quickSetupMut.isPending}>
              Create Property &amp; All Beds
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
