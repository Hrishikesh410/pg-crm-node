import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, Modal, Textarea } from '@/components/ui';
import { getErrorMessage } from '@/services/api';
import { propertyService } from '../services/propertyService';

const CSV_TEMPLATE = `propertyName,city,address,floorName,floorNumber,roomNumber,sharingCapacity,baseRent,amenities
Sunrise PG,Bengaluru,100 Feet Road Indiranagar,First Floor,1,101,2,12000,AC | Wi-Fi | Wardrobe
Sunrise PG,Bengaluru,100 Feet Road Indiranagar,First Floor,1,102,3,9000,Wi-Fi | Balcony`;

export interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export function CsvImportModal({ open, onClose, onSuccess, onError }: CsvImportModalProps) {
  const [csvText, setCsvText] = useState(CSV_TEMPLATE);
  const [csvPreview, setCsvPreview] = useState<any>(null);

  const previewCsvMut = useMutation({
    mutationFn: () => propertyService.previewCsvImport(csvText),
    onSuccess: (data) => setCsvPreview(data),
    onError: (e) => onError(getErrorMessage(e)),
  });

  const commitCsvMut = useMutation({
    mutationFn: () => propertyService.commitCsvImport(csvText),
    onSuccess: (data) => {
      setCsvPreview(null);
      onClose();
      onSuccess(`CSV Import complete: ${data.importedRooms} room(s) imported with auto-beds.`);
    },
    onError: (e) => onError(getErrorMessage(e)),
  });

  const handleClose = () => {
    setCsvPreview(null);
    onClose();
  };

  return (
    <Modal open={open} onClose={handleClose} title="Import Properties, Rooms & Beds via CSV" wide>
      <div className="space-y-3">
        <p className="text-xs text-slate-500">
          Paste CSV rows matching the template below. Beds are auto-created from{' '}
          <code>sharingCapacity</code>.
        </p>
        <Textarea
          aria-label="CSV import content"
          rows={6}
          className="font-mono text-xs"
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setCsvText(CSV_TEMPLATE)}>
            Load Template
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => previewCsvMut.mutate()}
            loading={previewCsvMut.isPending}
          >
            Validate &amp; Preview
          </Button>
        </div>
        {csvPreview && (
          <div className="space-y-2 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
            <div className="font-semibold">
              Total Rows: {csvPreview.totalRows} • Valid:{' '}
              <span className="text-emerald-600">{csvPreview.validRows}</span> • Errors:{' '}
              <span className="text-rose-600">{csvPreview.errors.length}</span>
            </div>
            {csvPreview.errors.length > 0 && (
              <div className="max-h-32 space-y-1 overflow-y-auto text-rose-600">
                {csvPreview.errors.map((err: any, idx: number) => (
                  <div key={idx}>
                    Row {err.rowNumber}: {err.error}
                  </div>
                ))}
              </div>
            )}
            {csvPreview.errors.length === 0 && csvPreview.validRows > 0 && (
              <Button
                size="xs"
                onClick={() => commitCsvMut.mutate()}
                loading={commitCsvMut.isPending}
              >
                Import {csvPreview.validRows} Valid Row(s)
              </Button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
