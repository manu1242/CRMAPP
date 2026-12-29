/**
 * Mobile models for the web "System Settings" page (CRM_Mahi Views/Settings/Index.cshtml),
 * served by Controllers/Api/Settings/CompanySettingsApiController.cs.
 * Keys are the exact web form field names.
 */

export type CompanySettingKey =
  | 'CompanyName'
  | 'CompanyGST'
  | 'CompanyPhone'
  | 'CompanyEmail'
  | 'CompanyAddress'
  | 'CompanyCity'
  | 'CompanyState'
  | 'CompanyPincode'
  | 'CompanyMapUrl'
  | 'CopyrightText'
  | 'GSTRate'
  | 'BookingPercentage'
  | 'EMIStructure'
  | 'AttendanceRequiredHours'
  | 'InvoicePrefix'
  | 'QuotationPrefix'
  | 'BookingPrefix'
  // Web 070d3a0: Unassigned lead assignment (every editor)
  | 'LeadAssignmentMode'
  | 'LeadAssignmentStrategy'
  | 'LeadAssignmentDistribution'
  | 'LeadAssignmentLeavePolicy'
  // Office working hours / lead activity / note editing (Admin, Partner)
  | 'LeadOfficeHoursStartTime'
  | 'LeadOfficeHoursEndTime'
  | 'LeadOfficeWorkingDays'
  | 'LeadInactivityThresholdValue'
  | 'LeadInactivityThresholdUnit'
  | 'LeadNoteEditWindowValue'
  | 'LeadNoteEditWindowUnit'
  // No-login alert grace period (Admin, Partner) — number in the unit next to it
  | 'AttendanceNoLoginGraceMinutes'
  | 'AttendanceNoLoginGraceUnit'
  // Browser session (Admin)
  | 'BrowserIdleTimeoutMinutes'
  | 'BrowserIdleTimeoutUnit'
  | 'BrowserMaximumSessionDays';

export type CompanySettingValues = Record<CompanySettingKey, string>;

export interface SettingsDuration {
  value: number;
  unit: 'Minutes' | 'Hours';
  minutes: number;
}

export interface CompanySettings {
  values: CompanySettingValues;
  /** data: URL or null */
  companyLogo: string | null;
  collapsedLogo: string | null;
  canEdit: boolean;
  isAdmin: boolean;
  maxLogoBytes: number;
  /** Web canManageLeadActivity (Admin / Partner): office hours, inactivity, note editing */
  canManageLeadActivity?: boolean;
  /** Web canManageSessionPolicy (Admin): browser session limits */
  canManageSessionPolicy?: boolean;
  options?: CompanySettingsOptions;
  /** `values` has these in minutes; here they are in the unit chosen on the web */
  durations?: { attendanceNoLoginGrace: SettingsDuration | null; browserIdleTimeout: SettingsDuration | null };
}

export interface CompanySettingsOptions {
  leadAssignmentModes: { value: string; label: string }[];
  leadAssignmentStrategies: { value: string; label: string }[];
  leadAssignmentDistributions?: { value: string; label: string }[];
  leadAssignmentLeavePolicies?: { value: string; label: string }[];
  workingDays: string[];
  timeUnits: string[];
  inactivityMax: { minutes: number; hours: number };
  noteEditMax: { minutes: number; hours: number };
  idleTimeout: { min: number; max: number };
  sessionLifetimeDays: { min: number; max: number };
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

export type LogoKind = 'company' | 'collapsed';

/** A picked image waiting to be uploaded with the next save. */
export interface PendingLogo {
  uri: string;
  name: string;
  type: string;
  size?: number;
}

export type SettingsSectionId =
  | 'profile'
  | 'address'
  | 'branding'
  | 'financial'
  | 'attendance'
  | 'numbering'
  | 'leadAssignment'
  | 'officeHours'
  | 'leadActivity'
  | 'session';
