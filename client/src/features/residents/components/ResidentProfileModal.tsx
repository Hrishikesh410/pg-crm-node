import React from 'react';
import { ArrowLeftRight, BellRing, FileText } from 'lucide-react';
import { Badge, Button, LoadingState, Modal } from '@/components/ui';
import { formatDisplayDate, formatINR } from '@/utils';
import { residentService } from '../services/residentService';
import { KycChecklist } from './KycChecklist';

export interface ResidentProfileModalProps {
  open: boolean;
  loading: boolean;
  profile: any;
  onClose: () => void;
  onUploadDoc: (docType: 'ID_PROOF' | 'AGREEMENT') => void;
  onEditResident: (resident: any) => void;
  onOpenChangeRoom: () => void;
  onOpenGiveNotice: () => void;
}

export function ResidentProfileModal({
  open,
  loading,
  profile,
  onClose,
  onUploadDoc,
  onEditResident,
  onOpenChangeRoom,
  onOpenGiveNotice,
}: ResidentProfileModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Resident Profile" wide>
      {loading && <LoadingState />}
      {profile && (
        <div className="space-y-5 text-sm">
          <KycChecklist
            hasIdProof={profile.resident.hasIdProof}
            hasAgreement={profile.resident.hasAgreement}
            hasEmergencyContact={profile.resident.hasEmergencyContact}
            onAddIdProof={() => onUploadDoc('ID_PROOF')}
            onAddAgreement={() => onUploadDoc('AGREEMENT')}
            onAddEmergencyContact={() => onEditResident(profile.resident)}
          />

          {/* Summary + Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <div>
              <div className="text-lg font-bold text-slate-900 dark:text-white">
                {profile.resident.fullName}
              </div>
              <div className="text-xs text-slate-500">
                {profile.resident.mobile}{' '}
                {profile.resident.currentBed
                  ? `• ${profile.resident.currentProperty} • Room ${profile.resident.currentRoom} / ${profile.resident.currentBed}`
                  : '• Not staying currently'}
              </div>
              <div className="mt-1 text-xs">
                Pending Dues:{' '}
                <strong className="text-rose-600">{formatINR(profile.resident.outstandingDues)}</strong>
              </div>
            </div>
            {profile.resident.activeStayId && (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="xs"
                  onClick={onOpenChangeRoom}
                  leftIcon={<ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Change Room
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={onOpenGiveNotice}
                  className="text-amber-700 dark:text-amber-300"
                  leftIcon={<BellRing className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Give Notice
                </Button>
              </div>
            )}
          </div>

          {/* Uploaded Documents */}
          {profile.documents && profile.documents.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-bold uppercase text-slate-500">
                Uploaded Documents ({profile.documents.length})
              </h4>
              <div className="space-y-1.5">
                {profile.documents.map((d: any) => (
                  <a
                    key={d.id}
                    href={residentService.getDocumentFileUrl(d.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                  >
                    <span className="flex items-center gap-2 font-medium text-brand-700 dark:text-brand-400">
                      <FileText className="h-4 w-4" /> [{d.docType.replace('_', ' ')}] {d.fileName}
                    </span>
                    <span className="text-slate-400">{(d.fileSize / 1024).toFixed(0)} KB</span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Stay History */}
          <div>
            <h4 className="mb-2 text-xs font-bold uppercase text-slate-500">
              Stay History ({profile.stays.length})
            </h4>
            <div className="space-y-2">
              {profile.stays.map((s: any) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <div className="font-semibold">
                      {s.propertyName} — Room {s.roomNumber} / {s.bedLabel}
                    </div>
                    <div className="text-slate-500">
                      {formatDisplayDate(s.moveInDate)} →{' '}
                      {s.moveOutDate ? formatDisplayDate(s.moveOutDate) : 'Present'} • Rent{' '}
                      {formatINR(s.monthlyRent)}
                    </div>
                  </div>
                  <Badge status={s.status} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
