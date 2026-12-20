import { useQuery, useQueryClient } from '@tanstack/react-query';
import { residentService } from '../services/residentService';

export function useResidentsList(statusFilter = '', kycPendingOnly = false) {
  return useQuery({
    queryKey:
      statusFilter || kycPendingOnly
        ? ['residents', statusFilter, kycPendingOnly]
        : ['residents'],
    queryFn: () =>
      residentService.list({
        status: statusFilter,
        kycPending: kycPendingOnly,
      }),
  });
}

export function useResidentProfile(profileId: number | null) {
  return useQuery({
    queryKey: ['resident-profile', profileId],
    enabled: profileId !== null,
    queryFn: () => residentService.getProfile(profileId!),
  });
}

export function useInvalidateResidents(profileId: number | null) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['residents'] });
    qc.invalidateQueries({ queryKey: ['resident-profile', profileId] });
    qc.invalidateQueries({ queryKey: ['ops-home'] });
    qc.invalidateQueries({ queryKey: ['ops-empty-beds'] });
    qc.invalidateQueries({ queryKey: ['ops-leaving-soon'] });
    qc.invalidateQueries({ queryKey: ['bed-map'] });
    qc.invalidateQueries({ queryKey: ['stays'] });
  };
}
