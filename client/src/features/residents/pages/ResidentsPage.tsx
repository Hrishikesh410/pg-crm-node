import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Eye, Pencil, Upload } from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { formatDisplayDate, formatINR, todayISO } from '@/utils';
import { Badge, Banner, Button, Card, Input, LoadingState, Modal, Select } from '@/components/ui';
import {
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  type Column,
} from '@/components/shared';
import { useAppConfig } from '@/contexts';
import { useEmptyBeds } from '@/features/properties';
import { residentService } from '../services/residentService';
import {
  useInvalidateResidents,
  useResidentProfile,
  useResidentsList,
} from '../hooks/useResidents';
import { ResidentProfileModal } from '../components/ResidentProfileModal';
import { ResidentFormModal } from '../components/ResidentFormModal';
import { ChangeRoomModal, type ChangeRoomFormState } from '../components/ChangeRoomModal';

const blankResident = {
  fullName: '',
  mobile: '',
  email: '',
  gender: 'Male',
  dateOfBirth: '',
  permanentAddress: '',
  currentAddress: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  emergencyContactRelation: '',
  idDocumentType: 'Aadhaar',
  idDocumentNumber: '',
  documentVerificationStatus: 'PENDING',
  status: 'PROSPECT',
  notes: '',
};

export function ResidentsPage() {
  const { config } = useAppConfig();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState('');
  const [kycPendingOnly, setKycPendingOnly] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState<any>(blankResident);
  const [profileId, setProfileId] = useState<number | null>(null);

  const [uploadDocType, setUploadDocType] = useState<'ID_PROOF' | 'AGREEMENT' | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeDate, setNoticeDate] = useState(todayISO());

  const [changeRoomOpen, setChangeRoomOpen] = useState(false);
  const [changeRoomConfirm, setChangeRoomConfirm] = useState(false);
  const [changeRoomForm, setChangeRoomForm] = useState<ChangeRoomFormState>({
    newBedId: '',
    changeDate: todayISO(),
    newMonthlyRent: '',
    notes: '',
  });

  useEffect(() => {
    const openId = searchParams.get('openId');
    if (openId) {
      setProfileId(Number(openId));
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const invalidateAll = useInvalidateResidents(profileId);
  const { data: residents = [], isLoading, error, refetch } = useResidentsList(
    statusFilter,
    kycPendingOnly
  );
  const { data: profile, isLoading: profileLoading } = useResidentProfile(profileId);
  const { data: emptyBedsData } = useEmptyBeds(changeRoomOpen);

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = { ...form, dateOfBirth: form.dateOfBirth || null };
      return editId ? residentService.update(editId, payload) : residentService.create(payload);
    },
    onSuccess: () => {
      invalidateAll();
      setModalOpen(false);
      setBanner({ type: 'success', msg: editId ? 'Resident updated.' : 'Resident added.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const uploadDocMut = useMutation({
    mutationFn: () => residentService.uploadDocument(profileId!, uploadDocType!, uploadFile!),
    onSuccess: () => {
      invalidateAll();
      setUploadDocType(null);
      setUploadFile(null);
      setBanner({ type: 'success', msg: 'Document uploaded and saved securely.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const noticeMut = useMutation({
    mutationFn: () => residentService.giveNotice(profile.resident.activeStayId, noticeDate),
    onSuccess: () => {
      invalidateAll();
      setNoticeOpen(false);
      setBanner({
        type: 'success',
        msg: `Move-out notice saved for ${formatDisplayDate(noticeDate)}.`,
      });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const changeRoomMut = useMutation({
    mutationFn: () =>
      residentService.changeRoom({
        stayId: profile.resident.activeStayId,
        newBedId: Number(changeRoomForm.newBedId),
        changeDate: changeRoomForm.changeDate,
        newMonthlyRent: Number(changeRoomForm.newMonthlyRent),
        notes: changeRoomForm.notes || undefined,
      }),
    onSuccess: (data) => {
      invalidateAll();
      setChangeRoomConfirm(false);
      setChangeRoomOpen(false);
      setBanner({
        type: 'success',
        msg: `Room changed from ${data.oldBedLabel} to ${data.newBedLabel}. Prorated rent: ${formatINR(data.oldProratedRent)} (old) + ${formatINR(data.newProratedRent)} (new).`,
      });
    },
    onError: (e) => {
      setChangeRoomConfirm(false);
      setBanner({ type: 'error', msg: getErrorMessage(e) });
    },
  });

  const openAdd = () => {
    setEditId(null);
    setForm(blankResident);
    setModalOpen(true);
  };

  const openEdit = (r: any) => {
    setEditId(r.id);
    setForm({ ...blankResident, ...r, dateOfBirth: r.dateOfBirth || '' });
    setModalOpen(true);
  };

  const emptyBeds = emptyBedsData?.beds || [];
  const selectedNewBed = emptyBeds.find((b: any) => String(b.bedId) === changeRoomForm.newBedId);

  const columns: Column<any>[] = [
    {
      key: 'name',
      header: 'Resident',
      sortable: true,
      sortValue: (r) => r.fullName,
      csvValue: (r) => r.fullName,
      render: (r) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-900 dark:text-white">{r.fullName}</span>
            {r.kycPending && (
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                KYC pending
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500">{r.mobile}</div>
        </div>
      ),
    },
    {
      key: 'bed',
      header: 'Room / Bed',
      sortable: true,
      sortValue: (r) => r.currentBed || '',
      csvValue: (r) =>
        r.currentBed ? `${r.currentProperty} / ${r.currentRoom} / ${r.currentBed}` : 'Unassigned',
      render: (r) =>
        r.currentBed ? (
          <div className="text-xs">
            <div className="font-medium">
              Room {r.currentRoom} / {r.currentBed}
            </div>
            <div className="text-slate-500">{r.currentProperty}</div>
          </div>
        ) : (
          <span className="text-xs text-slate-400">No active bed</span>
        ),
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
      key: 'dues',
      header: 'Pending Dues',
      align: 'right',
      sortable: true,
      sortValue: (r) => Number(r.outstandingDues || 0),
      csvValue: (r) => r.outstandingDues,
      render: (r) => <span className="font-semibold">{formatINR(r.outstandingDues)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex gap-1.5">
          <Button
            size="xs"
            onClick={() => setProfileId(r.id)}
            leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Open
          </Button>
          <Button
            size="xs"
            variant="secondary"
            onClick={() => openEdit(r)}
            aria-label={`Edit ${r.fullName}`}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Residents"
        subtitle="Profiles, KYC documents, stay history & room changes"
        helpText="Open any resident to check their 3-item KYC checklist (ID proof, Agreement, Emergency contact), upload documents, record Give Notice, or Change Room."
        actions={
          <Button onClick={openAdd} leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}>
            Add Resident
          </Button>
        }
      />

      {banner && <Banner type={banner.type} message={banner.msg} onClose={() => setBanner(null)} />}
      {isLoading && <LoadingState message="Loading residents..." />}
      {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}
      {!isLoading && !error && residents.length === 0 && (
        <EmptyState
          title="No residents yet"
          description="Tap New Booking to add the first one, or click Add Resident."
          action={
            <Button onClick={() => navigate('/bookings?new=1')}>New Booking</Button>
          }
        />
      )}

      {!isLoading && residents.length > 0 && (
        <DataTable
          data={residents}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Search by name, mobile, room, or bed..."
          searchFilter={(r, q) =>
            `${r.fullName} ${r.mobile} ${r.currentRoom || ''} ${r.currentBed || ''}`
              .toLowerCase()
              .includes(q)
          }
          csvFilename={`${config.exportPrefix}-residents.csv`}
          extraToolbar={
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <Select
                aria-label="Filter residents by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                placeholderOption="All Statuses"
                options={[
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'PROSPECT', label: 'Prospect' },
                  { value: 'CHECKED_OUT', label: 'Checked Out' },
                ]}
                containerClassName="flex-1 sm:w-auto sm:flex-initial"
              />
              <Button
                size="sm"
                variant={kycPendingOnly ? 'danger' : 'secondary'}
                onClick={() => setKycPendingOnly((k) => !k)}
                className={!kycPendingOnly ? 'text-rose-600 dark:text-rose-400' : ''}
              >
                KYC pending
              </Button>
            </div>
          }
          renderMobileCard={(r) => (
            <Card padding="sm" className="space-y-2">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold">{r.fullName}</span>
                    {r.kycPending && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        KYC pending
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">{r.mobile}</div>
                </div>
                <Badge status={r.status} />
              </div>
              <div className="flex justify-between text-xs">
                <span>{r.currentBed ? `Room ${r.currentRoom} / ${r.currentBed}` : 'No active bed'}</span>
                <span className="font-bold">Due: {formatINR(r.outstandingDues)}</span>
              </div>
              <div className="flex gap-2 pt-1">
                <Button size="xs" onClick={() => setProfileId(r.id)} className="flex-1">
                  Open Profile
                </Button>
                <Button size="xs" variant="secondary" onClick={() => openEdit(r)}>
                  Edit
                </Button>
              </div>
            </Card>
          )}
        />
      )}

      <ResidentProfileModal
        open={profileId !== null}
        loading={profileLoading}
        profile={profile}
        onClose={() => setProfileId(null)}
        onUploadDoc={(docType) => setUploadDocType(docType)}
        onEditResident={openEdit}
        onOpenChangeRoom={() => {
          setChangeRoomForm({
            newBedId: '',
            changeDate: todayISO(),
            newMonthlyRent: '',
            notes: '',
          });
          setChangeRoomOpen(true);
        }}
        onOpenGiveNotice={() => setNoticeOpen(true)}
      />

      {/* Document Upload Modal */}
      <Modal
        open={uploadDocType !== null}
        onClose={() => {
          setUploadDocType(null);
          setUploadFile(null);
        }}
        title={`Upload ${uploadDocType === 'ID_PROOF' ? 'ID Proof' : 'Agreement'}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            uploadDocMut.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Select file"
            required
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
            hint="Upload a photo (JPG, PNG, WEBP) or PDF file. Maximum size: 5 MB."
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setUploadDocType(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!uploadFile}
              loading={uploadDocMut.isPending}
              leftIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
            >
              Upload
            </Button>
          </div>
        </form>
      </Modal>

      {/* Give Notice Modal */}
      <Modal open={noticeOpen} onClose={() => setNoticeOpen(false)} title="Give Move-Out Notice">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            noticeMut.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Leaving Date"
            required
            type="date"
            value={noticeDate}
            onChange={(e) => setNoticeDate(e.target.value)}
            hint='They will appear under "Leaving soon" with their expected refund.'
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setNoticeOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={noticeMut.isPending}>
              Save Notice
            </Button>
          </div>
        </form>
      </Modal>

      <ChangeRoomModal
        open={changeRoomOpen}
        emptyBeds={emptyBeds}
        form={changeRoomForm}
        onChange={setChangeRoomForm}
        onReview={() => setChangeRoomConfirm(true)}
        onClose={() => setChangeRoomOpen(false)}
      />

      <ConfirmDialog
        open={changeRoomConfirm}
        danger={false}
        title="Confirm Room Change"
        message={`Move ${profile?.resident?.fullName} from Bed ${profile?.resident?.currentBed} to Bed ${selectedNewBed?.bedLabel || ''} on ${formatDisplayDate(changeRoomForm.changeDate)} at ${formatINR(changeRoomForm.newMonthlyRent)}/month? Rent for this month will be split between both beds and full stay history will be preserved.`}
        confirmLabel="Yes, Change Room"
        loading={changeRoomMut.isPending}
        onConfirm={() => changeRoomMut.mutate()}
        onCancel={() => setChangeRoomConfirm(false)}
      />

      <ResidentFormModal
        open={modalOpen}
        isEditing={Boolean(editId)}
        form={form}
        isPending={saveMutation.isPending}
        onChange={setForm}
        onSubmit={() => saveMutation.mutate()}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
