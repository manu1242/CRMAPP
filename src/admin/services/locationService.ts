import { apiClient } from '../../api/apiClient';
import { API_ENDPOINTS } from '../../api/endpoints';

export interface MapPlace {
  displayName: string;
  latitude: number;
  longitude: number;
  postalCode?: string | null;
}

/** Map search and address lookup. The server asks OpenStreetMap, as it does for the web property form. */
export const locationService = {
  search: async (query: string, postalCode?: string): Promise<MapPlace[]> => {
    const res = await apiClient.get<{ data?: MapPlace[] }>(API_ENDPOINTS.LOCATION.SUGGESTIONS, { query, postalCode: postalCode || undefined });
    return res?.data ?? [];
  },
  addressOf: async (latitude: number, longitude: number): Promise<MapPlace | null> => {
    const res = await apiClient.get<{ data?: MapPlace }>(API_ENDPOINTS.LOCATION.REVERSE, { latitude, longitude });
    return res?.data ?? null;
  },
};
