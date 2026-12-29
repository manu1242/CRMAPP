import { apiClient } from '../../api/apiClient';
import { API_ENDPOINTS } from '../../api/endpoints';
import { CampaignForm, campaignFields, CampaignSummary, toCampaignForm } from './campaignForm';

interface Envelope<T> {
  success: boolean;
  message?: string;
  data?: T;
}

const { MANAGE, MANAGE_BY_ID, SET_ENABLED } = API_ENDPOINTS.ADVERTISEMENTS;

export const advertisementsApi = {
  list: async () => (await apiClient.get<Envelope<{ campaigns: CampaignSummary[] }>>(MANAGE)).data?.campaigns ?? [],
  get: async (id: number) => toCampaignForm((await apiClient.get<Envelope<any>>(MANAGE_BY_ID(id))).data),
  save: (form: CampaignForm) => {
    const body = new FormData();
    campaignFields(form).forEach(([name, value]) => body.append(name, value as any));
    // Up to ten pictures on a phone connection
    return apiClient.postForm<Envelope<null>>(MANAGE, body, { timeout: 180000 });
  },
  setEnabled: (id: number, enabled: boolean) => apiClient.post<Envelope<null>>(`${SET_ENABLED(id)}?enabled=${enabled}`),
  remove: (id: number) => apiClient.delete<Envelope<null>>(MANAGE_BY_ID(id)),
};

export function advertisementError(err: any): string {
  if (err?.response?.status === 403) return 'Your account doesn’t have permission to manage advertisements.';
  if (err?.response?.status === 404 && !err.response.data?.message) return 'The server doesn’t have this feature yet. Update the CRM server first.';
  return err?.response?.data?.message || 'Check your connection and try again.';
}
