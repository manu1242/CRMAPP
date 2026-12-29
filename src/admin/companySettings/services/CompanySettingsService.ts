import { apiClient } from '../../../api/apiClient';
import { API_ENDPOINTS } from '../../../api/endpoints';
import {
  ApiEnvelope,
  CompanySettingKey,
  CompanySettings,
  LogoKind,
  PendingLogo,
} from '../models/CompanySettingsTypes';

export const CompanySettingsService = {
  get: (signal?: AbortSignal) =>
    apiClient.get<ApiEnvelope<CompanySettings>>(API_ENDPOINTS.COMPANY_SETTINGS.BASE, undefined, { signal }),

  /**
   * Saves one screen. Only the changed fields are sent; the server fills in every other web form field
   * with its saved value and runs the web SettingsController.UpdateSettings.
   */
  update: (
    fields: Partial<Record<CompanySettingKey, string>>,
    logos?: { companyLogo?: PendingLogo | null; collapsedLogo?: PendingLogo | null }
  ) => {
    const form = new FormData();
    Object.entries(fields).forEach(([key, value]) => form.append(key, value ?? ''));
    if (logos?.companyLogo) form.append('CompanyLogo', logos.companyLogo as any);
    if (logos?.collapsedLogo) form.append('CollapsedLogo', logos.collapsedLogo as any);
    return apiClient.putForm<ApiEnvelope<CompanySettings>>(API_ENDPOINTS.COMPANY_SETTINGS.BASE, form);
  },

  removeLogo: (kind: LogoKind) =>
    apiClient.delete<ApiEnvelope<CompanySettings | null>>(API_ENDPOINTS.COMPANY_SETTINGS.LOGO(kind)),
};

export const settingsErrorMessage = (error: any, fallback = 'Something went wrong. Please try again.') => {
  // 404 with no API message = the server hasn't been updated with Controllers/Api/Settings yet.
  if (error?.response?.status === 404 && !error?.response?.data?.message) {
    return 'System settings aren’t available on the server yet. Ask your administrator to deploy the latest CRM update.';
  }
  return error?.response?.data?.message || error?.message || fallback;
};
