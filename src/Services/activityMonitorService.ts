import { apiClient } from '../api/apiClient';
import { API_ENDPOINTS } from '../api/endpoints';
import type { ApiResponse } from './attendanceService';
import { downloadAndShareFile } from './downloadService';

/** Web Attendance & Activity Monitor (AttendanceActivityMonitorController). Date-times are India time without a zone. */
export type MonitorTab = 'all' | 'leave' | 'no-login' | 'attendance-missing' | 'sign-ins' | 'activity' | 'zero-activity';

export interface MonitorRow {
  userId: number;
  name: string;
  email?: string | null;
  role?: string | null;
  teamId?: number | null;
  /** None | Approved | Pending | Rejected | Cancelled */
  leaveStatus: string;
  leaveType?: string | null;
  leaveFrom?: string | null;
  leaveTo?: string | null;
  upcomingLeave?: string | null;
  hasUpcomingLeave: boolean;
  crmSignInCountToday: number;
  firstCrmSignInToday?: string | null;
  attendanceCheckInTime?: string | null;
  attendanceCheckedIn: boolean;
  noCrmSignInAfterGrace: boolean;
  noAttendanceCheckInAfterGrace: boolean;
  approvedLeaveToday: boolean;
  leadsAssignedToday: number;
  leadsCreated: number;
  leadActivities: number;
  completedFollowUps: number;
  whatsAppMessages: number;
  leaveHistory: string[];
  activityExpected: boolean;
  activityDone: boolean;
}

export interface MonitorData {
  date: string;
  tab: string;
  teams: { id: number; name: string }[];
  roles: string[];
  leaveStatuses: string[];
  teamSize: number;
  onApprovedLeaveTodayCount: number;
  upcomingLeaveCount: number;
  noCrmSignInCount: number;
  noAttendanceCheckInCount: number;
  crmSignInCount: number;
  pageNumber: number;
  totalPages: number;
  totalRows: number;
  gracePeriodLabel: string;
  /** Sign-in history is only kept for the current day */
  signInDataAvailableForSelectedDate: boolean;
  rows: MonitorRow[];
}

export interface MonitorFilters {
  date: string; // yyyy-MM-dd
  team: string;
  role: string;
  leaveStatus: string;
  attendanceStatus: string;
  tab: MonitorTab;
  search: string;
}

/** Only the filters that are set; 'all' is the server's default. */
export function monitorParams(filters: MonitorFilters, page?: number): Record<string, string | number> {
  const params: Record<string, string | number> = { date: filters.date, tab: filters.tab };
  if (filters.team) params.team = Number(filters.team);
  if (filters.role) params.role = filters.role;
  if (filters.leaveStatus && filters.leaveStatus !== 'all') params.leaveStatus = filters.leaveStatus;
  if (filters.attendanceStatus && filters.attendanceStatus !== 'all') params.attendanceStatus = filters.attendanceStatus;
  if (filters.search.trim()) params.search = filters.search.trim();
  if (page) params.page = page;
  return params;
}

export const activityMonitorService = {
  get: (filters: MonitorFilters, page: number, signal?: AbortSignal) =>
    apiClient.get<ApiResponse<MonitorData>>(API_ENDPOINTS.ATTENDANCE.ACTIVITY_MONITOR, monitorParams(filters, page), { signal }),

  exportCsv: (filters: MonitorFilters) => {
    const query = Object.entries(monitorParams(filters))
      .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
      .join('&');
    return downloadAndShareFile({
      url: `${API_ENDPOINTS.ATTENDANCE.ACTIVITY_MONITOR_EXPORT}?${query}`,
      fileName: `Activity_Monitor_${filters.date}.csv`,
      mimeType: 'text/csv',
      dialogTitle: 'Activity monitor export',
    });
  },
};
