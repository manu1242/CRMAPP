import { CompanySettingKey, CompanySettings, SettingsSectionId } from './models/CompanySettingsTypes';

export interface SettingsSection {
  id: SettingsSectionId;
  title: string;
  /** One-line purpose shown on the hub and under the screen title. */
  subtitle: string;
  group: SettingsGroup;
  route: string;
  fields: CompanySettingKey[];
  /** Web shows the card only for some roles; hidden sections are skipped everywhere. */
  visible?: (data: CompanySettings) => boolean;
}

export type SettingsGroup = 'Company' | 'Business rules' | 'Leads & sessions';
export const SETTINGS_GROUPS: SettingsGroup[] = ['Company', 'Business rules', 'Leads & sessions'];

/**
 * The web page is one long form with four cards. On mobile each topic gets its own screen:
 * "Company Information" is split into Profile / Address / Brand so every screen stays short.
 */
export const SETTINGS_SECTIONS: SettingsSection[] = [
  {
    id: 'profile',
    title: 'Company profile',
    subtitle: 'Legal name, GSTIN and contact details',
    group: 'Company',
    route: '/admin/settings/company/profile',
    fields: ['CompanyName', 'CompanyGST', 'CompanyPhone', 'CompanyEmail'],
  },
  {
    id: 'address',
    title: 'Address & location',
    subtitle: 'Registered address and map link',
    group: 'Company',
    route: '/admin/settings/company/address',
    fields: ['CompanyAddress', 'CompanyCity', 'CompanyState', 'CompanyPincode', 'CompanyMapUrl'],
  },
  {
    id: 'branding',
    title: 'Brand & logos',
    subtitle: 'Company logo, sidebar logo and footer text',
    group: 'Company',
    route: '/admin/settings/company/branding',
    fields: ['CopyrightText'],
  },
  {
    id: 'financial',
    title: 'Financial configuration',
    subtitle: 'GST rate, booking amount and EMI stages',
    group: 'Business rules',
    route: '/admin/settings/company/financial',
    fields: ['GSTRate', 'BookingPercentage', 'EMIStructure'],
  },
  {
    id: 'attendance',
    title: 'Attendance policy',
    subtitle: 'Daily hours target and no-login alert',
    group: 'Business rules',
    route: '/admin/settings/company/attendance',
    fields: ['AttendanceRequiredHours', 'AttendanceNoLoginGraceMinutes', 'AttendanceNoLoginGraceUnit'],
  },
  {
    id: 'numbering',
    title: 'Document numbering',
    subtitle: 'Invoice, quotation and booking prefixes',
    group: 'Business rules',
    route: '/admin/settings/company/numbering',
    fields: ['InvoicePrefix', 'QuotationPrefix', 'BookingPrefix'],
  },
  {
    id: 'leadAssignment',
    title: 'Unassigned lead assignment',
    subtitle: 'Assign new unassigned leads manually or automatically',
    group: 'Leads & sessions',
    route: '/admin/settings/company/lead-assignment',
    fields: ['LeadAssignmentMode', 'LeadAssignmentStrategy', 'LeadAssignmentDistribution', 'LeadAssignmentLeavePolicy'],
    // Only when the server sends it (an older server would otherwise fail validation for every save)
    visible: (d) => d.values?.LeadAssignmentMode !== undefined,
  },
  {
    id: 'officeHours',
    title: 'Office working hours',
    subtitle: 'Used by the lead response & office-hours report',
    group: 'Leads & sessions',
    route: '/admin/settings/company/office-hours',
    fields: ['LeadOfficeHoursStartTime', 'LeadOfficeHoursEndTime', 'LeadOfficeWorkingDays'],
    visible: (d) => !!d.canManageLeadActivity,
  },
  {
    id: 'leadActivity',
    title: 'Lead activity & notes',
    subtitle: 'Inactivity reason threshold and note editing window',
    group: 'Leads & sessions',
    route: '/admin/settings/company/lead-activity',
    fields: ['LeadInactivityThresholdValue', 'LeadInactivityThresholdUnit', 'LeadNoteEditWindowValue', 'LeadNoteEditWindowUnit'],
    visible: (d) => !!d.canManageLeadActivity,
  },
  {
    id: 'session',
    title: 'Browser session',
    subtitle: 'Web sign-out after inactivity and maximum session length',
    group: 'Leads & sessions',
    route: '/admin/settings/company/session',
    fields: ['BrowserIdleTimeoutMinutes', 'BrowserIdleTimeoutUnit', 'BrowserMaximumSessionDays'],
    visible: (d) => !!d.canManageSessionPolicy,
  },
];

/** Sections this user may see (web hides some cards by role). */
export const visibleSections = (data?: CompanySettings | null) =>
  SETTINGS_SECTIONS.filter((section) => !section.visible || (!!data && section.visible(data)));

export const sectionById = (id: SettingsSectionId) => SETTINGS_SECTIONS.find((s) => s.id === id)!;

export const sectionForField = (key: CompanySettingKey) => SETTINGS_SECTIONS.find((s) => s.fields.includes(key));

export interface FieldCopy {
  label: string;
  placeholder?: string;
  /** Web help-text under the input. */
  help?: string;
  required?: boolean;
}

/** Labels, placeholders and help text copied from Views/Settings/Index.cshtml. */
export const FIELD_COPY: Record<CompanySettingKey, FieldCopy> = {
  CompanyName: { label: 'Company name', placeholder: 'UPropTech', help: 'Enter your company’s legal name.', required: true },
  CompanyGST: {
    label: 'GST number',
    placeholder: '22AAAAA0000A1Z5',
    help: '15-character GSTIN: 2 digits, 10 PAN characters, entity code, Z, and a check character.',
    required: true,
  },
  CompanyPhone: { label: 'Phone number', placeholder: '10-digit mobile number', help: 'Valid 10-digit Indian mobile number starting with 6–9.', required: true },
  CompanyEmail: { label: 'Email address', placeholder: 'info@company.com', help: 'Official email for correspondence.', required: true },
  CompanyAddress: {
    label: 'Street address',
    placeholder: 'Building, street, area',
    help: 'Street address only — city, state and pincode have their own fields.',
    required: true,
  },
  CompanyCity: { label: 'City', placeholder: 'City', required: true },
  CompanyState: { label: 'State', placeholder: 'State', required: true },
  CompanyPincode: { label: 'Pincode', placeholder: '6-digit pincode', help: 'Valid 6-digit Indian pincode.', required: true },
  CompanyMapUrl: { label: 'Map URL', placeholder: 'https://maps.google.com/...', help: 'Optional map link for this address (HTTP or HTTPS only).' },
  CopyrightText: { label: 'Copyright text', placeholder: 'UPropTech', help: 'Custom copyright text for the footer. Leave empty for the default.' },
  GSTRate: { label: 'GST rate', placeholder: '5', help: 'Applied to quotation and invoice calculations (0–100%).', required: true },
  BookingPercentage: {
    label: 'Default booking',
    placeholder: '20',
    help: 'Initial payment percentage (0–100%). Must match the first EMI stage.',
    required: true,
  },
  EMIStructure: {
    label: 'EMI structure',
    placeholder: '20-30-30-20',
    help: 'Hyphen-separated stages must total 100%, and the first stage must equal Default booking.',
    required: true,
  },
  AttendanceRequiredHours: {
    label: 'Required hours per day',
    placeholder: '8',
    help: 'Defaults to 8 hours. Half-day payout credit starts at half this target.',
    required: true,
  },
  InvoicePrefix: { label: 'Invoice prefix', placeholder: 'INV', required: true },
  QuotationPrefix: { label: 'Quotation prefix', placeholder: 'QT', required: true },
  BookingPrefix: { label: 'Booking prefix', placeholder: 'BK', required: true },
  LeadAssignmentMode: { label: 'Assignment mode', help: 'Manual keeps new unassigned leads for an admin to assign.' },
  LeadAssignmentStrategy: { label: 'Automatic strategy', help: 'Used only when the mode is Automatic.' },
  LeadAssignmentDistribution: { label: 'Agent distribution', help: 'Used only when the mode is Automatic.' },
  LeadAssignmentLeavePolicy: { label: 'Employees on approved leave' },
  AttendanceNoLoginGraceMinutes: {
    label: 'No-login grace period',
    placeholder: '30',
    help: 'How long after the scheduled start an employee can be missing before they are flagged. Up to 12 hours.',
    required: true,
  },
  AttendanceNoLoginGraceUnit: { label: 'Grace period unit' },
  LeadOfficeHoursStartTime: { label: 'Start time', placeholder: '09:00 AM', help: '12-hour format, such as 09:00 AM.', required: true },
  LeadOfficeHoursEndTime: { label: 'End time', placeholder: '06:00 PM', help: '12-hour format, such as 06:00 PM.', required: true },
  LeadOfficeWorkingDays: { label: 'Working days', required: true },
  LeadInactivityThresholdValue: {
    label: 'Ask for a reason after',
    placeholder: '24',
    help: 'Agents must give a reason before working on a lead that had no activity for this long.',
    required: true,
  },
  LeadInactivityThresholdUnit: { label: 'Inactivity unit' },
  LeadNoteEditWindowValue: {
    label: 'Notes can be edited for',
    placeholder: '24',
    help: 'After this time a lead note can no longer be edited.',
    required: true,
  },
  LeadNoteEditWindowUnit: { label: 'Note editing unit' },
  BrowserIdleTimeoutMinutes: { label: 'Sign out after inactivity', placeholder: '30', help: 'Time without activity before the web signs the user out (5 minutes to 8 hours).', required: true },
  BrowserIdleTimeoutUnit: { label: 'Inactivity unit' },
  BrowserMaximumSessionDays: { label: 'Maximum session length', placeholder: '30', help: 'Days a web sign-in can last before the user must sign in again.', required: true },
};

/** Logo rules from SettingsController.UpdateSettings / TryValidateLogoImage. */
export const LOGO_RULES = {
  maxBytes: 2 * 1024 * 1024,
  maxSide: 4096,
  maxPixels: 16_777_216,
  types: ['image/png', 'image/jpeg', 'image/jpg', 'image/gif'],
  hint: 'PNG, JPG or GIF · up to 2 MB · max 4096 × 4096 px',
};

export const ATTENDANCE_STEP = 0.25;

export const SETTINGS_STRINGS = {
  hubTitle: 'System settings',
  hubSubtitle: 'Company details, billing rules and document numbering',
  save: 'Save changes',
  saving: 'Saving…',
  saved: 'Settings saved',
  discardTitle: 'Discard changes?',
  discardBody: 'You have unsaved changes on this screen. Leave without saving?',
  keepEditing: 'Keep editing',
  discard: 'Discard',
  readOnly: 'View only — you don’t have permission to change system settings.',
  unsaved: 'Unsaved changes',
  noChanges: 'No changes',
  draft: 'Unsaved',
  complete: 'Complete',
  needsAttention: (n: number) => `${n} to fix`,
  blockedTitle: 'Complete another section first',
  blockedBody: (section: string) =>
    `All settings are saved together. Your changes here are kept — fill in “${section}” and tap Save there to save both.`,
  openSection: (section: string) => `Open ${section}`,
};
