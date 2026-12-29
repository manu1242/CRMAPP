import { apiClient } from '../../../api/apiClient';
import { API_ENDPOINTS } from '../../../api/endpoints';
import { downloadAndShareFile } from '../../../Services/downloadService';
import {
  AgentPerformanceDetails,
  AgentTargetRequest,
  AnalyticsPayload,
  AnalyticsTargetsRequest,
  ApiEnvelope,
  CustomReportBuilder,
  CustomReportRunRequest,
  CustomReportRunResult,
  CustomReportSaveRequest,
  LeadActivityDetail,
  ReportFilterValues,
  ReportMenuItem,
  ReportPage,
  StandardReportKey,
} from '../models/ReportTypes';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Same query parameters the web filter form submits. from/to are only meaningful for a custom period;
 * the UI-only `chip` is never sent.
 */
export function toReportParams(filters: ReportFilterValues): Record<string, string | number> {
  const params: Record<string, string | number> = { period: filters.period };
  if (filters.period === 'custom') {
    if (filters.from) params.from = filters.from;
    if (filters.to) params.to = filters.to;
  }
  if (filters.agentId != null) params.agentId = filters.agentId;
  if (filters.source) params.source = filters.source;
  if (filters.stage) params.stage = filters.stage;
  if (filters.propertyId != null) params.propertyId = filters.propertyId;
  if (filters.leadStatus) params.leadStatus = filters.leadStatus;
  if (filters.search?.trim()) params.search = filters.search.trim();
  if (filters.slaMinutes != null) params.slaMinutes = filters.slaMinutes;
  if (filters.slaUnit && filters.slaValue != null) {
    params.slaUnit = filters.slaUnit;
    params.slaValue = filters.slaValue;
  }
  if (filters.eventType) params.eventType = filters.eventType;
  return params;
}

const toQueryString = (params: Record<string, string | number>) =>
  Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');

const stamp = () => new Date().toISOString().slice(0, 10);

export const ReportsService = {
  getMenu: (signal?: AbortSignal) =>
    apiClient.get<ApiEnvelope<ReportMenuItem[]>>(API_ENDPOINTS.REPORTS.MENU, undefined, { signal }),

  /** One web page of a standard report (fixed web page size of 25 rows). */
  getReport: (key: StandardReportKey, filters: ReportFilterValues, page: number, signal?: AbortSignal) =>
    apiClient.get<ApiEnvelope<ReportPage>>(
      API_ENDPOINTS.REPORTS.REPORT(key),
      { ...toReportParams(filters), page },
      { signal }
    ),

  getAgentDetails: (agentId: number, filters: ReportFilterValues, signal?: AbortSignal) =>
    apiClient.get<ApiEnvelope<AgentPerformanceDetails>>(
      API_ENDPOINTS.REPORTS.AGENT_DETAILS(agentId),
      toReportParams(filters),
      { signal }
    ),

  /** Web Agent matrix → Targets → "Save target" (Admin). */
  saveAgentTarget: (request: AgentTargetRequest) =>
    apiClient.post<ApiEnvelope<{ success: boolean }>>(API_ENDPOINTS.REPORTS.AGENT_TARGETS, request),

  getLeadTimeline: (
    leadId: number,
    filters: ReportFilterValues,
    pages: { eventsPage: number; documentsPage: number },
    signal?: AbortSignal
  ) =>
    apiClient.get<ApiEnvelope<LeadActivityDetail>>(
      API_ENDPOINTS.REPORTS.LEAD_TIMELINE(leadId),
      { ...toReportParams(filters), ...pages },
      { signal }
    ),

  /** Downloads the exact Excel workbook the web "Export Excel" button produces. */
  exportReport: (key: StandardReportKey, filters: ReportFilterValues, title: string) =>
    downloadAndShareFile({
      url: `${API_ENDPOINTS.REPORTS.EXPORT(key)}?${toQueryString(toReportParams(filters))}`,
      fileName: `${title.replace(/[^A-Za-z0-9-]+/g, '-')}-${stamp()}.xlsx`,
      mimeType: XLSX_MIME,
      dialogTitle: title,
    }),

  exportLeadTimeline: (leadId: number, filters: ReportFilterValues) =>
    downloadAndShareFile({
      url: `${API_ENDPOINTS.REPORTS.LEAD_TIMELINE_EXPORT(leadId)}?${toQueryString(toReportParams(filters))}`,
      fileName: `Lead-activity-${leadId}-${stamp()}.xlsx`,
      mimeType: XLSX_MIME,
      dialogTitle: `Lead activity ${leadId}`,
    }),

  /* ── 360° Analytics / My Targets ───────────────────────────────────── */

  getAnalytics: (filters: ReportFilterValues, signal?: AbortSignal) =>
    apiClient.get<ApiEnvelope<AnalyticsPayload>>(API_ENDPOINTS.REPORTS.ANALYTICS, toReportParams(filters), { signal }),

  saveAnalyticsTargets: (request: AnalyticsTargetsRequest) =>
    apiClient.post<ApiEnvelope<{ message: string }>>(API_ENDPOINTS.REPORTS.ANALYTICS_TARGETS, request),

  /** The web's unassigned-pool "Assign" button posts to Leads/UpdateAssignment — mobile twin: agent-tracking/assign. */
  assignLead: (leadId: number, agentId: number) =>
    apiClient.post<ApiEnvelope<unknown>>(API_ENDPOINTS.LEADS.AGENT_TRACKING_ASSIGN, { leadId, agentId }),

  /* ── Custom report builder ─────────────────────────────────────────── */

  getCustomBuilder: (signal?: AbortSignal) =>
    apiClient.get<ApiEnvelope<CustomReportBuilder>>(API_ENDPOINTS.REPORTS.CUSTOM, undefined, { signal }),

  runCustomReport: (request: CustomReportRunRequest) =>
    apiClient.post<ApiEnvelope<CustomReportRunResult>>(API_ENDPOINTS.REPORTS.CUSTOM_RUN, request),

  saveCustomReport: (request: CustomReportSaveRequest) =>
    apiClient.post<ApiEnvelope<{ success: boolean; reportId: number }>>(API_ENDPOINTS.REPORTS.CUSTOM_SAVE, request),

  deleteCustomReport: (reportId: number) =>
    apiClient.delete<ApiEnvelope<{ success: boolean }>>(API_ENDPOINTS.REPORTS.CUSTOM_DELETE(reportId)),
};

/** Server message from an axios error (backend envelope `{ success, message }`). */
export const reportErrorMessage = (error: any, fallback = 'Something went wrong. Please try again.') => {
  // 404 with no API message = the server hasn't been updated with Controllers/Api/Reports yet.
  if (error?.response?.status === 404 && !error?.response?.data?.message) {
    return 'Reports aren’t available on the server yet. Ask your administrator to deploy the latest CRM update.';
  }
  return error?.response?.data?.message || error?.message || fallback;
};
