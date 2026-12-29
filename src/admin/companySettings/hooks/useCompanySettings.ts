import { useCallback, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../../auth/store/authStore';
import { useCompanySettingsDraftStore } from '../store/useCompanySettingsDraftStore';
import { CompanySettingsService } from '../services/CompanySettingsService';
import { withDisplayDurations } from '../validation';
import { ApiEnvelope, CompanySettingKey, CompanySettings, LogoKind, PendingLogo } from '../models/CompanySettingsTypes';

/** Module-level so react-query keeps the same result object between renders. */
const selectSettings = (res: ApiEnvelope<CompanySettings>) => withDisplayDurations(res.data);

/** Scoped per tenant so a cached (or persisted) copy of another workspace's settings is never shown. */
export function useCompanySettingsKey() {
  const tenantId = useAuthStore((state) => state.user?.tenantId);
  return ['company-settings', tenantId ?? 'none'] as const;
}

export function useCompanySettings() {
  const queryKey = useCompanySettingsKey();
  const ensureScope = useCompanySettingsDraftStore((s) => s.ensureScope);
  // Unsaved drafts belong to one workspace.
  const scope = String(queryKey[1]);
  useEffect(() => ensureScope(scope), [ensureScope, scope]);
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => CompanySettingsService.get(signal),
    select: selectSettings,
    staleTime: 60 * 1000,
  });
}

/** The save response already holds the refreshed settings — write it into the cache, and refresh the app header. */
function useApplyFreshSettings() {
  const queryClient = useQueryClient();
  const queryKey = useCompanySettingsKey();
  return useCallback(
    (fresh: CompanySettings | null | undefined, message: string) => {
      if (fresh) queryClient.setQueryData(queryKey, { success: true, message, data: fresh });
      else queryClient.invalidateQueries({ queryKey });
      // Header logo / company name come from the branding endpoint.
      queryClient.invalidateQueries({ queryKey: ['branding'] });
    },
    [queryClient, queryKey]
  );
}

export function useSaveCompanySettings() {
  const apply = useApplyFreshSettings();
  return useMutation({
    mutationFn: (input: {
      fields: Partial<Record<CompanySettingKey, string>>;
      companyLogo?: PendingLogo | null;
      collapsedLogo?: PendingLogo | null;
    }) => CompanySettingsService.update(input.fields, { companyLogo: input.companyLogo, collapsedLogo: input.collapsedLogo }),
    onSuccess: (res) => apply(res.data, res.message),
  });
}

export function useRemoveCompanyLogo() {
  const apply = useApplyFreshSettings();
  return useMutation({
    mutationFn: (kind: LogoKind) => CompanySettingsService.removeLogo(kind),
    onSuccess: (res) => apply(res.data, res.message),
  });
}
