/**
 * Typed models for the mobile Reports API (CRM_Mahi Controllers/Api/Reports/*).
 * Field names match the camelCase JSON emitted by ASP.NET.
 */

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

/** Route keys — identical to the backend route segments. */
export type StandardReportKey =
  | 'lead-source'
  | 'agent-performance'
  | 'response-followup'
  | 'bookings-revenue'
  | 'lead-activity';

export type ReportKey = StandardReportKey | 'analytics' | 'custom-builder' | 'lead-office-hours';

export interface ReportMenuItem {
  key: ReportKey;
  action: string;
  label: string;
  description: string;
  icon: string;
  canView: boolean;
  canExport: boolean;
}

export interface ReportOption {
  id: number;
  name: string;
  leadCount: number;
  isActive: boolean;
  isNew: boolean;
}

export interface ReportFilter {
  period: string;
  from: string;
  to: string;
  compareFrom: string;
  compareTo: string;
  agentId: number | null;
  slaMinutes: number;
  slaIsCustom: boolean;
  slaUnit: string;
  slaValue: number;
  source: string | null;
  stage: string | null;
  propertyId: number | null;
  leadStatus: string | null;
  search: string | null;
  allAgentsLeadCount: number;
  agents: ReportOption[];
  sources: string[];
  stages: string[];
  properties: ReportOption[];
  leadStatuses: string[];
  slaOptions: number[];
  periods: string[];
}

export interface ReportKpi {
  label: string;
  value: string;
  note: string;
  icon: string;
  tone: string;
}

export interface ReportPagination {
  pageNumber: number;
  pageSize: number;
  totalRows: number;
  totalPages: number;
}

export interface ReportRow {
  leadId: number | null;
  drilldownAgentId: number | null;
  agentId: number | null;
  agentIsActive: boolean | null;
  agentIsNew: boolean;
  isSummary: boolean;
  hasActivity: boolean;
  isAssigned: boolean;
  cells: (string | null)[];
}

export interface ReportTable {
  title: string;
  description: string;
  columns: string[];
  rows: ReportRow[];
  pagination: ReportPagination;
}

/* ── Web analytics blocks (ViewModels/Reports/ReportsViewModels.cs) ───── */

export interface AgentPerformanceAnalytics {
  leadCount: number;
  assignedLeadCount: number;
  attemptedCallCount: number;
  responseInSlaCount: number;
  completedFollowUpCount: number;
  scheduledFollowUpCount: number;
  visitCount: number;
  bookingCount: number;
  bookedLeadCount: number;
  bookedValue: number;
  newLeadCount: number;
  contactedLeadCount: number;
  pendingFollowUpLeadCount: number;
  completedSiteVisitLeadCount: number;
  confirmedBookingLeadCount: number;
  droppedLeadCount: number;
}

export interface ResponseFollowUpAnalytics {
  totalLeads: number;
  callAttemptCount: number;
  queueLeadCount: number;
  overdueFollowUpCount: number;
  sources: { source: string; leadCount: number; noCallCount: number; overdueCount: number; otherActionCount: number }[];
}

export interface BookingsRevenueAnalytics {
  rows: {
    label: string;
    bookedValueText: string;
    cashReceivedText: string;
    outstandingText: string;
    bookedValue: number;
    cashReceived: number;
    outstanding: number;
  }[];
}

export interface LeadActivityAnalytics {
  leadCount: number;
  withActivityCount: number;
  sources: {
    source: string;
    activeCount: number;
    inactiveCount: number;
    leadCount: number;
    assignedCount: number;
    unassignedCount: number;
  }[];
}

export interface ReportAnalytics {
  agentPerformance: AgentPerformanceAnalytics | null;
  responseFollowUp: ResponseFollowUpAnalytics | null;
  bookingsRevenue: BookingsRevenueAnalytics | null;
  leadActivity: LeadActivityAnalytics | null;
}

export interface AgentTarget {
  targetId: number;
  agentId: number;
  agentName: string;
  metric: string;
  metricLabel: string;
  periodStart: string;
  periodEnd: string;
  targetValue: number;
  achievedValue: number;
  remainingValue: number;
  progressPercentage: number;
}

export interface AgentEngagement {
  agentId: number;
  agentName: string;
  activeDaysThisMonth: number;
  elapsedMonthDays: number;
  callAttempts: number;
  noAnswerCalls: number;
  whatsAppMessages: number;
  completedVisits: number;
  notes: number;
  stageUpdates: number;
  lastLeadActivity: string | null;
  isInactiveForSla: boolean;
}

export interface TouchpointConversion {
  channel: string;
  leadsWithTouchpoint: number;
  bookedLeads: number;
  conversionRate: number;
  isHighestConversionRate: boolean;
}

export interface ReportPage {
  action: string;
  title: string;
  description: string;
  notice: string | null;
  canExport: boolean;
  filter: ReportFilter;
  kpis: ReportKpi[];
  tables: ReportTable[];
  analytics: ReportAnalytics;
  canManageAgentTargets: boolean;
  agentTargets: AgentTarget[];
  agentEngagement: AgentEngagement[];
  touchpointConversions: TouchpointConversion[];
  targetMetrics: { key: string; label: string }[];
}

/** Quick ranges offered in the Filters sheet besides the web periods (sent as the web's custom range). */
export type QuickRange = '7d' | '30d';

/** Filters the user picks on mobile. Same names/semantics as the web filter forms. */
export interface ReportFilterValues {
  /** Web period value: all, today, yesterday, week, month, quarter, year, custom. */
  period: string;
  /** UI only — the quick range ("7d" / "30d") that produced a custom range. Never sent to the server. */
  chip?: QuickRange;
  /** yyyy-MM-dd, only sent when period === 'custom' */
  from?: string;
  to?: string;
  agentId?: number;
  source?: string;
  search?: string;
  /** Lead & source only */
  stage?: string;
  /** Agent matrix / 360° only */
  propertyId?: number;
  leadStatus?: string;
  /** Agent matrix only */
  slaMinutes?: number;
  slaUnit?: 'minutes' | 'hours';
  slaValue?: number;
  /** Lead activity timeline only */
  eventType?: string;
}

export interface AgentPerformanceLead {
  leadId: number;
  name: string;
  source: string;
  stage: string;
  leadAge: string;
  firstResponse: string;
  responseInSla: boolean;
  nextFollowUp: string;
  visits: number;
  bookingSummary: string;
  dropReason: string | null;
  preConversionActivity: string | null;
}

export interface AgentPerformanceDetails {
  agentId: number;
  agentName: string;
  from: string;
  to: string;
  slaMinutes: number;
  slaTargetLabel: string;
  totalLeads: number;
  visibleLeadCount: number;
  activeLeadCount: number;
  newLeadCount: number;
  contactedLeadCount: number;
  pendingFollowUpLeadCount: number;
  completedSiteVisitLeadCount: number;
  confirmedBookingLeadCount: number;
  droppedLeadCount: number;
  urgentFollowUpCount: number;
  leadsAddedToday: number;
  leadsAddedYesterday: number;
  callAttemptsToday: number;
  callAttemptsYesterday: number;
  leadsUpdatedToday: number;
  leadsUpdatedYesterday: number;
  engagement: AgentEngagement | null;
  kpis: ReportKpi[];
  leads: AgentPerformanceLead[];
  droppedLeads: AgentPerformanceLead[];
}

export interface AgentTargetRequest {
  agentId: number;
  metric: string;
  periodStart: string;
  periodEnd: string;
  targetValue: number;
}

export interface LeadActivityEvent {
  occurredOn: string;
  event: string;
  category: string;
  actorId: number | null;
  actor: string | null;
  details: string | null;
  elapsed: string;
}

export interface LeadActivityDocument {
  name: string;
  actor: string | null;
  occurredOn: string;
  elapsed: string;
}

export interface LeadActivityDetail {
  leadId: number;
  leadName: string;
  source: string | null;
  campaign: string | null;
  stage: string | null;
  status: string | null;
  agentName: string | null;
  preferredLocation: string | null;
  requirement: string | null;
  bhk: string | null;
  propertyType: string | null;
  ageToBooking: string;
  nextAction: string | null;
  nextActionOwner: string | null;
  nextActionDue: string | null;
  eventType: string;
  eventTypes: string[];
  createdOn: string;
  canExport: boolean;
  filter: ReportFilter;
  kpis: ReportKpi[];
  events: LeadActivityEvent[];
  eventsPagination: ReportPagination;
  documents: LeadActivityDocument[];
  documentsPagination: ReportPagination;
}

/* ── 360° Analytics (web ReportsController.Analytics JSON) ─────────────── */

export interface AnalyticsAgent {
  id: string;
  name: string;
  initials: string;
  role: string;
  phone: string;
  isNew: boolean;
  adminStatus: 'Active' | 'Inactive';
  performanceScore: number;
  performanceLabel: string;
  performanceTheme: string;
  lastActivityAt: string | null;
  activeDaysMonth: number;
  totalDaysMonth: number;
  assignedLeads: number;
  newLeadsCount: number;
  followupCount: number;
  contactedCount: number;
  todayCount: number;
  yesterdayCount: number;
  unfollowedCount: number;
  stoppedCount: number;
  leadsTarget: number;
  leadsClosed: number;
  siteVisitTarget: number;
  siteVisitsDone: number;
  siteVisitTodayDone: boolean;
  bookingTarget: number;
  bookingsDone: number;
  revenueTargetCr: number;
  revenueAchievedCr: number;
  revenuePendingCr: number;
  conversionBarNumerator: number;
  conversionBarDenominator: number;
  callsMade: number;
  whatsappSent: number;
  followupsCompleted: number;
  lastActivityTime: string;
  lastActivityType: string;
  lastConnectedLead: string;
}

export interface AnalyticsLeadActivity {
  type: string;
  direction: string;
  dateTime: string;
  agent: string;
  duration: string;
  outcome: string;
  outcomeTheme: string;
  summary: string;
  nextStep: string;
}

export interface AnalyticsLead {
  id: string;
  agentId: string | null;
  name: string;
  phone: string;
  email: string;
  property: string;
  source: string;
  stage: string;
  isDropped: boolean;
  hasPendingFollowUp: boolean;
  dayTag: string;
  budget: string;
  joinedDateTime: string;
  assignmentHistory: string;
  interestStatus: string;
  interestTheme: string;
  buyerRequirements: string;
  followupRequired: boolean;
  nextFollowup: string;
  siteVisitsCount: number;
  siteVisitsDetail: string;
  lastActivity: string;
  lastTime: string;
  notes: string;
  stageTransitions: { stage: string; dateTime: string; agent: string; status: string }[];
  detailedActivities: AnalyticsLeadActivity[];
}

export interface AnalyticsUnassignedLead {
  id: string;
  name: string;
  phone: string;
  property: string;
  source: string;
}

export interface AnalyticsProperty {
  name: string;
  location: string;
  assignedAgents: string;
  enquiries: number;
  siteVisits: number;
  bookings: number;
  pending: number;
  achievedCr: number;
  pendingCr: number;
}

export interface AnalyticsActivityLog {
  type: string;
  agent: string;
  lead: string;
  property: string;
  time: string;
  detail: string;
}

export interface AnalyticsPayload {
  agents: AnalyticsAgent[];
  leads: AnalyticsLead[];
  unassigned: AnalyticsUnassignedLead[];
  properties: AnalyticsProperty[];
  activity: AnalyticsActivityLog[];
  filters: {
    agents: { id: number; name: string }[];
    properties: { id: number; name: string }[];
    sources: string[];
    leadStatuses: string[];
    stages: string[];
    selected: {
      period: string;
      from: string;
      to: string;
      agentId: number | null;
      propertyId: number | null;
      source: string | null;
      leadStatus: string | null;
      search: string | null;
      activeTab: string;
    };
  };
  summary: {
    totalLeadCount: number;
    assignedLeadCount: number;
    unassignedLeadCount: number;
    confirmedBookingCount: number;
    pendingFollowUpCount: number;
    droppedLeadCount: number;
    revenueCollected: number;
    revenueTarget: number;
    isTenantAdmin: boolean;
  };
}

export interface AnalyticsTargetsRequest {
  agentId: number;
  periodStart: string;
  periodEnd: string;
  leadClosuresTarget: number;
  siteVisitsTarget: number;
  bookingsTarget: number;
  /** Rupees (the web form converts its ₹ Cr input × 1,00,00,000 before posting). */
  revenueTarget: number;
}

/* ── Custom report builder (web: CustomReportBuilderViewModels.cs) ───────── */

export interface CustomReportField {
  id: string;
  label: string;
}

export interface CustomReportSource {
  id: string;
  name: string;
  module: string;
  fields: CustomReportField[];
}

export interface CustomReportSummary {
  reportId: number;
  reportName: string;
  description: string | null;
  columnsJson: string;
  filtersJson: string | null;
  updatedOn: string;
  resultCount: number | null;
}

export interface CustomReportBuilder {
  sources: CustomReportSource[];
  savedReports: CustomReportSummary[];
  canExport: boolean;
  rowLimit: number;
  maxSources: number;
  maxSearchLength: number;
}

export interface CustomReportSourceSelection {
  sourceId: string;
  fields: string[];
}

export type CustomDateRangeMode = 'as_of_today' | 'custom_range';

export interface CustomReportRunRequest {
  reportId?: number | null;
  sources: CustomReportSourceSelection[];
  dateRangeMode: CustomDateRangeMode;
  from?: string | null;
  to?: string | null;
  search?: string | null;
}

export interface CustomReportSaveRequest extends CustomReportRunRequest {
  reportName: string;
  description?: string | null;
}

export interface CustomReportResultTable {
  sourceId: string;
  title: string;
  columns: CustomReportField[];
  rows: Record<string, unknown>[];
  totalRows: number;
}

export interface CustomReportRunResult {
  tables: CustomReportResultTable[];
  rowLimit: number;
  resultCount: number;
}

/** Shape of a saved report's FiltersJson (web SaveCustomReport). */
export interface CustomReportSavedFilters {
  dateRangeMode?: CustomDateRangeMode;
  from?: string | null;
  to?: string | null;
  search?: string | null;
}

/* ── Lead response & Office-Hours (web Reports/LeadResponseOfficeHours, 070d3a0) ── */
export type OfficeHoursFilter = 'all' | 'within' | 'outside';

export interface OfficeHoursTimelineItem {
  occurredOn: string;
  activity: string;
  actor?: string | null;
  elapsedFromPrevious?: string | null;
}

export interface OfficeHoursLead {
  leadId: number;
  encodedLeadId?: string;
  leadName: string;
  contact?: string | null;
  email?: string | null;
  propertyName?: string | null;
  source?: string | null;
  status?: string | null;
  stage?: string | null;
  owner?: string | null;
  createdOn: string;
  createdWithinOfficeHours: boolean;
  activityCount: number;
  timeline: OfficeHoursTimelineItem[];
}

export interface LeadOfficeHoursReport {
  filter: {
    period: string;
    from?: string | null;
    to?: string | null;
    agentId?: number | null;
    interestedProject?: string | null;
    source?: string | null;
    search?: string | null;
    officeHours?: string | null;
    agents: ReportOption[];
    interestedProjects: string[];
    sources: string[];
    periods: string[];
  };
  officeStartTime: string;
  officeEndTime: string;
  officeWorkingDays: string;
  configurationNotice?: string | null;
  totalLeads: number;
  withinOfficeHoursCount: number;
  outsideOfficeHoursCount: number;
  filteredLeadCount: number;
  pagination: ReportPagination;
  leads: OfficeHoursLead[];
}
