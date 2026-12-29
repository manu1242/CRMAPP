import { apiClient } from '../api/apiClient';
import { API_ENDPOINTS } from '../api/endpoints';

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

// 1. Agent Attendance Overview Types
export interface HeaderStats {
  totalAgents: number;
  workingDays: number;
  avgAttendancePercentage: number;
  currentMonthName: string;
  currentMonthShort: string;
  year: number;
  month: number;
}

export interface AgentOverviewItem {
  agentId: number;
  encodedAgentId: string;
  username: string;
  email: string;
  role: string;
  profileImage: string | null;
  attendancePercentage: number;
  presentDays: number;
  absentDays: number;
  workingDays: number;
  performance: string;
  performanceKey: string;
  /** Linked login user id (web: user id, or agent id when no login exists) */
  userId?: number;
  phone?: string;
  /** Approved / joining date — attendance is counted from this date */
  joinDate?: string;
  /** Web AgentList "View Calendar": own calendar (Calendar View) / everyone's (Calendar ViewAll or AttendanceManagement) */
  canViewCalendar?: boolean;
}

export interface AgentOverviewData {
  headerStats: HeaderStats;
  agents: AgentOverviewItem[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  /** Web: Attendance/AgentList "Export" permission */
  canExport?: boolean;
}

export interface AgentOverviewParams {
  search?: string;
  role?: string;
  performance?: string;
  year?: number;
  month?: number;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}

// 2. Selected Employee Calendar Details Types
export interface SelectableAgent {
  userId: number;
  encodedUserId: string;
  username: string;
  email: string;
  role: string;
}

export interface CalendarHeaderStats {
  todayTotalLogins: number;
  todayTotalLogouts: number;
  todayTotalHours: number;
  hasActiveSession: boolean;
  todayAttendanceId: number;
}

export interface CalendarDayItem {
  date: string;
  dayNumber: number;
  status: string;
  statusKey: string;
  totalHours: number;
  loginTime: string | null;
  logoutTime: string | null;
  hasLogin: boolean;
  hasLogout: boolean;
  correctionRequested: boolean;
  correctionStatus: string;
  correctionReason: string | null;
  attendanceId: number;
  isToday: boolean;
  isFuture: boolean;
}

export interface DayIntervalItem {
  index: number;
  login: string;
  logout: string | null;
  duration: string;
}

export interface PendingCorrectionRequest {
  attendanceId: number;
  agentId: number;
  encodedAgentId: string;
  agentName: string;
  date: string;
  formattedDate: string;
  reason: string;
  status: string;
}

export interface CalendarData {
  selectedAgent: AgentOverviewItem;
  selectableAgents: SelectableAgent[];
  year: number;
  month: number;
  daysInMonth: number;
  headerStats: CalendarHeaderStats;
  calendarDays: CalendarDayItem[];
  todayIntervals: DayIntervalItem[];
  pendingCorrectionRequests: PendingCorrectionRequest[];
  canManageAttendance: boolean;
  /** Web Calendar "Leave Requests" form: own calendar, any role except Admin/SuperAdmin, Attendance Create. */
  canRequestLeave?: boolean;
  /** Web "Pending Leave Reviews": Attendance Management access. */
  canReviewLeave?: boolean;
  leaveTypes?: LeaveTypeOption[];
  /** Latest 20 requests of the agent shown on the calendar. */
  leaveRequests?: LeaveRequestItem[];
  /** Pending requests this reviewer may approve or reject. */
  pendingLeaveRequests?: LeaveRequestItem[];
}

export interface LeaveTypeOption {
  value: string;
  label: string;
}

export type LeaveStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';

export interface LeaveRequestItem {
  leaveRequestId: number;
  agentId: number;
  encodedAgentId: string;
  agentName: string;
  leaveType: string;
  leaveTypeLabel: string;
  fromDate: string; // yyyy-MM-dd
  toDate: string; // yyyy-MM-dd
  formattedDates: string;
  totalDays: number;
  reason: string;
  status: LeaveStatus | string;
  requestedOn: string;
  rejectionReason?: string | null;
}

export interface RequestLeavePayload {
  leaveType: string;
  fromDate: string; // yyyy-MM-dd
  toDate: string; // yyyy-MM-dd
  reason: string;
}

export interface ReviewLeavePayload {
  leaveRequestId: number;
  rejectionReason?: string;
}

export interface CalendarParams {
  agentId?: string | number;
  year?: number;
  month?: number;
}

// 3. Date Intervals Types
export interface DateIntervalsData {
  date: string;
  attendanceId: number;
  hasActiveSession: boolean;
  intervals: DayIntervalItem[];
  /** The agent is on approved leave that day: the server refuses a clock-in. */
  approvedLeave?: boolean;
}

export interface DateIntervalsParams {
  agentId: string | number;
  date: string;
}

// 4-8. Action Payloads & Responses
export interface LoginPayload {
  agentId?: string | number;
  attendanceId?: number;
  date?: string;
}

export interface LoginResultData {
  attendanceId: number;
  agentId: number;
  encodedAgentId: string;
  loginTime: string;
  status: string;
}

export interface LogoutPayload {
  attendanceId: number;
  /** Required by the server (max 500 characters). */
  reason: string;
}

export interface LogoutResultData {
  attendanceId: number;
  agentId: number;
  encodedAgentId: string;
  logoutTime: string;
  status: string;
}

export interface RequestCorrectionPayload {
  attendanceId: number;
  reason: string;
  agentId?: string | number;
  date?: string;
}

export interface ApproveCorrectionPayload {
  attendanceId: number;
  approvedHours: number;
}

export interface RejectCorrectionPayload {
  attendanceId: number;
}

export const attendanceService = {
  /**
   * 1. Retrieve total agent stats, agent cards with attendance rates, working days, present/absent counts, and performance classifications.
   */
  getAgentOverview: async (params?: AgentOverviewParams): Promise<ApiResponse<AgentOverviewData>> => {
    return await apiClient.get<ApiResponse<AgentOverviewData>>(
      API_ENDPOINTS.ATTENDANCE.AGENT_OVERVIEW,
      params
    );
  },

  /**
   * 2. Retrieve complete calendar grid for the month, individual date attendance status, login/logout intervals for today, header activity stats, employee selector list, and pending correction requests.
   */
  getCalendar: async (params?: CalendarParams): Promise<ApiResponse<CalendarData>> => {
    return await apiClient.get<ApiResponse<CalendarData>>(
      API_ENDPOINTS.ATTENDANCE.CALENDAR,
      params
    );
  },

  /**
   * 3. Retrieve all login and logout session intervals for a selected agent on a specific date.
   */
  getIntervals: async (params: DateIntervalsParams): Promise<ApiResponse<DateIntervalsData>> => {
    return await apiClient.get<ApiResponse<DateIntervalsData>>(
      API_ENDPOINTS.ATTENDANCE.INTERVALS,
      params
    );
  },

  /**
   * 4. Clock in an agent for the current day.
   */
  login: async (payload: LoginPayload): Promise<ApiResponse<LoginResultData>> => {
    return await apiClient.post<ApiResponse<LoginResultData>>(
      API_ENDPOINTS.ATTENDANCE.LOGIN,
      payload
    );
  },

  /**
   * 5. Clock out an agent for the current day.
   */
  logout: async (payload: LogoutPayload): Promise<ApiResponse<LogoutResultData>> => {
    return await apiClient.post<ApiResponse<LogoutResultData>>(
      API_ENDPOINTS.ATTENDANCE.LOGOUT,
      payload
    );
  },

  /**
   * 6. Submit a correction request for incomplete or missing attendance.
   */
  requestCorrection: async (payload: RequestCorrectionPayload): Promise<ApiResponse<Record<string, any>>> => {
    return await apiClient.post<ApiResponse<Record<string, any>>>(
      API_ENDPOINTS.ATTENDANCE.REQUEST_CORRECTION,
      payload
    );
  },

  /**
   * 7. Approve a pending attendance correction request.
   */
  approveCorrection: async (payload: ApproveCorrectionPayload): Promise<ApiResponse<Record<string, any>>> => {
    return await apiClient.post<ApiResponse<Record<string, any>>>(
      API_ENDPOINTS.ATTENDANCE.APPROVE_CORRECTION,
      payload
    );
  },

  /**
   * 8. Reject a pending attendance correction request.
   */
  rejectCorrection: async (payload: RejectCorrectionPayload): Promise<ApiResponse<Record<string, any>>> => {
    return await apiClient.post<ApiResponse<Record<string, any>>>(
      API_ENDPOINTS.ATTENDANCE.REJECT_CORRECTION,
      payload
    );
  },

  /**
   * 9. Request leave / weekly off / public holiday for the signed-in agent (web Attendance/RequestLeave).
   */
  requestLeave: async (payload: RequestLeavePayload): Promise<ApiResponse<LeaveRequestItem>> => {
    return await apiClient.post<ApiResponse<LeaveRequestItem>>(
      API_ENDPOINTS.ATTENDANCE.REQUEST_LEAVE,
      payload
    );
  },

  /**
   * 10. Approve a pending leave request (web Attendance/ApproveLeave).
   */
  approveLeave: async (payload: ReviewLeavePayload): Promise<ApiResponse<null>> => {
    return await apiClient.post<ApiResponse<null>>(API_ENDPOINTS.ATTENDANCE.APPROVE_LEAVE, payload);
  },

  /**
   * 11. Reject a pending leave request (web Attendance/RejectLeave).
   */
  rejectLeave: async (payload: ReviewLeavePayload): Promise<ApiResponse<null>> => {
    return await apiClient.post<ApiResponse<null>>(API_ENDPOINTS.ATTENDANCE.REJECT_LEAVE, payload);
  },

  /**
   * 12. Cancel an already approved leave (web Attendance/CancelLeave, Attendance Management).
   */
  cancelLeave: async (leaveRequestId: number): Promise<ApiResponse<null>> => {
    return await apiClient.post<ApiResponse<null>>(API_ENDPOINTS.ATTENDANCE.CANCEL_LEAVE, { leaveRequestId });
  },
};
