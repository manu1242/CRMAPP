import { apiClient } from '../../api/apiClient';
import { API_ENDPOINTS } from '../../api/endpoints';
import { exportToExcel } from '../../Services/exportService';
import { downloadAndShareFile } from '../../Services/downloadService';
import { ApiResponse, LeadQueryParams } from '../models/LeadTypes';

/** The web Leads page's permission flags (GET /api/v1/lead-actions/meta). */
export interface LeadPageMeta {
  role: string;
  isAdmin: boolean;
  isPartnerTeam: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canExport: boolean;
  canBulkUpload: boolean;
  canViewSource: boolean;
  canEditRegistration: boolean;
  canLogCalls: boolean;
  canSyncIntegrations: boolean;
  canAutoAssign: boolean;
  registrationStatuses: string[];
  callOutcomes: string[];
}

export interface AutoAssignResult {
  success: boolean;
  message: string;
  assignments?: { agentName: string; leadName: string }[];
  skippedLeads?: string[];
  executivesWithoutLocation?: number;
  executivesWithoutLocationNames?: string[];
}

export interface HandoverAgent {
  userId: number;
  name: string;
  role?: string;
}

export const errorMessage = (err: any, fallback: string) =>
  err?.response?.data?.message || err?.message || fallback;

// Web "Download sample" bulk-upload template (Views/Leads/Index.cshtml downloadSampleTemplate)
const TEMPLATE_ROWS = [
  [
    'Name', 'Contact', 'Email', 'Stage', 'Status', 'Group', 'Source', 'Preferred Location', 'Sqft', 'Facing', 'Type',
    'Property Type', 'BHK', 'Location Distance', 'Requirement', 'Executive ID (Enter User ID)', 'Follow Up Date (YYYY-MM-DD)',
    'Rating', 'Comments', 'Lead Registration Status',
  ],
  [
    'John Doe', '9999999999', 'john@example.com', 'New', 'Active', 'Group A', 'Website', 'Hyderabad', '1200', 'North',
    'Residential', 'Apartment', '3BHK', '5km', 'Immediate', '1', '2026-12-01', '', '', 'Not Registered',
  ],
];

/** Query string for the server export (same filters as the Leads list; selected ids = "Export selected"). */
function exportQuery(
  params: LeadQueryParams,
  format: 'excel' | 'csv',
  selectedIds: number[],
  all?: { includeSuppressedStages: boolean }
): string {
  const values: Record<string, string | number | undefined> = {
    format,
    search: params.search,
    stage: params.stage,
    status: params.status,
    source: params.source,
    executiveId: params.executiveId,
    from: params.from,
    to: params.to,
    quick: params.quick,
    sortDir: params.sortDir,
    projects: params.projectFilters?.join(','),
    selectedIds: selectedIds.length ? selectedIds.join(',') : undefined,
    // Web 070d3a0 "Export all"
    all: all ? 'true' : undefined,
    includeSuppressedStages: all?.includeSuppressedStages ? 'true' : undefined,
  };
  return Object.entries(values)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
}

export const LeadActionsService = {
  getMeta: async (): Promise<LeadPageMeta | null> => {
    const res = await apiClient.get<ApiResponse<LeadPageMeta>>(API_ENDPOINTS.LEAD_ACTIONS.META);
    return res?.data ?? null;
  },

  recordCall: (leadId: number) => apiClient.post<ApiResponse<any>>(API_ENDPOINTS.LEAD_ACTIONS.RECORD_CALL(leadId)),

  saveCallOutcome: (leadId: number, outcome: string, details?: string) =>
    apiClient.post<ApiResponse<any>>(API_ENDPOINTS.LEAD_ACTIONS.CALL_OUTCOME(leadId), { outcome, details: details?.trim() || undefined }),

  updateRegistration: (leadId: number, status: string) =>
    apiClient.post<ApiResponse<any>>(API_ENDPOINTS.LEAD_ACTIONS.REGISTRATION(leadId), { status }),

  bulkDelete: (leadIds: number[]) => apiClient.post<ApiResponse<any>>(API_ENDPOINTS.LEAD_ACTIONS.BULK_DELETE, { leadIds }),

  bulkUpload: (file: { uri: string; name: string; mimeType?: string | null }) => {
    const form = new FormData();
    form.append('file', {
      uri: file.uri,
      name: file.name || 'leads.xlsx',
      type: file.mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    } as any);
    return apiClient.postForm<ApiResponse<any>>(API_ENDPOINTS.LEAD_ACTIONS.BULK_UPLOAD, form, { timeout: 120000 });
  },

  markReadyToBook: (leadId: number) => apiClient.post<ApiResponse<any>>(API_ENDPOINTS.LEAD_ACTIONS.READY_TO_BOOK(leadId)),

  getHandoverAgents: async (): Promise<HandoverAgent[]> => {
    const res = await apiClient.get<ApiResponse<HandoverAgent[]>>(API_ENDPOINTS.LEAD_ACTIONS.HANDOVER_AGENTS);
    return res?.data ?? [];
  },

  assignToAgent: (leadId: number, agentId: number) =>
    apiClient.post<ApiResponse<any>>(API_ENDPOINTS.LEAD_ACTIONS.ASSIGN_AGENT(leadId), { agentId }),

  autoAssign: async (mode: 'location' | 'performance'): Promise<AutoAssignResult> => {
    const res = await apiClient.post<ApiResponse<AutoAssignResult>>(API_ENDPOINTS.LEAD_ACTIONS.AUTO_ASSIGN(mode), undefined, {
      timeout: 180000,
    });
    return { ...(res?.data as AutoAssignResult), success: true, message: res?.message || (res?.data as any)?.message || 'Leads assigned' };
  },

  syncIntegrations: () =>
    apiClient.post<ApiResponse<any>>(API_ENDPOINTS.LEAD_ACTIONS.SYNC_INTEGRATIONS, undefined, { timeout: 120000 }),

  /**
   * Web Leads "Export" — the server builds the Excel / CSV with the web's filters, role scope and columns
   * (GET api/v1/leads/export → LeadsController.ExportFilteredExcel / Csv). Pass lead ids to export only those.
   */
  exportLeads: (
    params: LeadQueryParams,
    format: 'excel' | 'csv',
    selectedIds: number[] = [],
    all?: { includeSuppressedStages: boolean }
  ) => {
    const extension = format === 'excel' ? 'xlsx' : 'csv';
    return downloadAndShareFile({
      url: `${API_ENDPOINTS.LEADS.EXPORT}?${exportQuery(all ? {} : params, format, selectedIds, all)}`,
      fileName: `Leads_Export_${new Date().toISOString().split('T')[0]}.${extension}`,
      mimeType: format === 'excel' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv',
      dialogTitle: 'Leads export',
    });
  },

  /** Web "Download sample" — the bulk upload template. */
  downloadTemplate: async () => {
    await exportToExcel({ data: TEMPLATE_ROWS, fileName: 'Lead_Upload_Sample', sheetName: 'Lead Template' });
  },
};
