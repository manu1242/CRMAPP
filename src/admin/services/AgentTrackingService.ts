import { apiClient } from '../../api/apiClient';
import { API_ENDPOINTS } from '../../api/endpoints';
import { ApiResponse } from '../models/QuoatationTypes';
import {
  AgentTrackingData,
  AgentTrackingFilters,
  AssignAgentLeadPayload,
} from '../models/AgentTrackingTypes';

/**
 * Fetch agent lead tracking data (scoped agents, stats, filter options and leads).
 * Backend: Controllers/Api/AgentTrackingApiController.cs (web LeadsController.AgentTracking).
 */
export async function getAgentLeadTracking(f: AgentTrackingFilters): Promise<ApiResponse<AgentTrackingData>> {
  const qs = new URLSearchParams({ page: String(f.page ?? 1), pageSize: String(f.pageSize ?? 20) });
  if (f.executiveId) qs.append('executiveId', String(f.executiveId));
  if (f.search) qs.append('search', f.search);
  if (f.stage && f.stage !== 'All') qs.append('stage', f.stage);
  if (f.source && f.source !== 'All') qs.append('source', f.source);
  if (f.createdFrom) qs.append('createdFrom', f.createdFrom);
  if (f.createdTo) qs.append('createdTo', f.createdTo);
  return apiClient.get<ApiResponse<AgentTrackingData>>(`${API_ENDPOINTS.LEADS.AGENT_TRACKING}?${qs.toString()}`);
}

/**
 * Assigns or reassigns an agent to a lead (web LeadsController.UpdateAssignment rules).
 */
export async function assignAgentLead(payload: AssignAgentLeadPayload): Promise<ApiResponse<any>> {
  return apiClient.post<ApiResponse<any>>(API_ENDPOINTS.LEADS.AGENT_TRACKING_ASSIGN, payload);
}
