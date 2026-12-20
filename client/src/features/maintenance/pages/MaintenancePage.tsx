import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Plus, Wrench } from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { MAINTENANCE_PRIORITIES, MAINTENANCE_STATUSES } from '@/constants';
import { Badge, Banner, Button, Input, LoadingState, Modal, Select, Textarea } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader } from '@/components/shared';
import { usePropertiesList } from '@/features/properties';
import { maintenanceService } from '../services/maintenanceService';
import { useInvalidateMaintenance, useMaintenanceTickets } from '../hooks/useMaintenance';

export function MaintenancePage() {
  const invalidate = useInvalidateMaintenance();
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [form, setForm] = useState({
    propertyId: '',
    title: '',
    description: '',
    priority: 'MEDIUM',
    assignedStaff: '',
  });

  const { data: properties = [] } = usePropertiesList();
  const { data: tickets = [], isLoading, error, refetch } = useMaintenanceTickets(
    statusFilter,
    priorityFilter
  );

  const createMutation = useMutation({
    mutationFn: () =>
      maintenanceService.create({ ...form, propertyId: Number(form.propertyId) }),
    onSuccess: () => {
      invalidate();
      setModalOpen(false);
      setForm({
        propertyId: '',
        title: '',
        description: '',
        priority: 'MEDIUM',
        assignedStaff: '',
      });
      setBanner({ type: 'success', msg: 'Maintenance ticket created.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      maintenanceService.updateStatus(id, status),
    onSuccess: () => invalidate(),
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Maintenance Tickets"
        subtitle="Track complaints, assign staff & audit full status history"
        actions={
          <Button
            onClick={() => setModalOpen(true)}
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          >
            New Ticket
          </Button>
        }
      />

      {banner && <Banner type={banner.type} message={banner.msg} onClose={() => setBanner(null)} />}

      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
        <Select
          aria-label="Filter by ticket status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          placeholderOption="All Statuses"
          options={MAINTENANCE_STATUSES.map((s) => ({ value: s, label: s.replace('_', ' ') }))}
          containerClassName="w-full sm:w-auto"
        />
        <Select
          aria-label="Filter by ticket priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          placeholderOption="All Priorities"
          options={MAINTENANCE_PRIORITIES.map((p) => ({ value: p, label: p }))}
          containerClassName="w-full sm:w-auto"
        />
      </div>

      {isLoading && <LoadingState message="Loading tickets..." />}
      {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}
      {!isLoading && tickets.length === 0 && (
        <EmptyState
          title="No maintenance tickets"
          description="All clear! Create a ticket when a repair or complaint arises."
        />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {tickets.map((t: any) => (
          <div key={t.id} className="card space-y-3 p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 rounded-lg bg-brand-50 p-2 text-brand-600 dark:bg-brand-950/60">
                  <Wrench className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-white">{t.title}</h3>
                  <div className="text-xs text-slate-500">
                    {t.propertyName} {t.roomNumber ? `• Room ${t.roomNumber}` : ''}{' '}
                    {t.assignedStaff ? `• Staff: ${t.assignedStaff}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex gap-1.5">
                <Badge status={t.priority} />
                <Badge status={t.status} />
              </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">{t.description}</p>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-theme-border pt-3">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {t.statusHistory.length} status update(s)
              </span>
              <Select
                aria-label={`Update status for ${t.title}`}
                value={t.status}
                onChange={(e) => statusMutation.mutate({ id: t.id, status: e.target.value })}
                options={MAINTENANCE_STATUSES.map((s) => ({ value: s, label: s.replace('_', ' ') }))}
                className="min-h-[34px] py-1 text-xs"
                containerClassName="w-auto"
              />
            </div>
          </div>
        ))}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Maintenance Ticket">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          <Select
            label="Property"
            required
            placeholderOption="Select Property"
            value={form.propertyId}
            onChange={(e) => setForm({ ...form, propertyId: e.target.value })}
            options={properties.map((p: any) => ({ value: p.id, label: p.name }))}
          />
          <Input
            label="Issue Title"
            required
            placeholder="Issue Title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
          <Textarea
            label="Description"
            required
            rows={3}
            placeholder="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Priority"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
              options={MAINTENANCE_PRIORITIES.map((p) => ({ value: p, label: p }))}
            />
            <Input
              label="Assigned Staff"
              placeholder="Assigned Staff"
              value={form.assignedStaff}
              onChange={(e) => setForm({ ...form, assignedStaff: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              Create Ticket
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
