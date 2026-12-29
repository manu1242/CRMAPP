import { CompanySettingKey, CompanySettings, CompanySettingValues } from './models/CompanySettingsTypes';
import { FIELD_COPY, SETTINGS_SECTIONS, SettingsSection } from './constants';

/**
 * Instant on-device feedback that mirrors SettingsController.ValidateSettings (CRM_Mahi).
 * The server runs the web's own validation on every save and stays the source of truth.
 */

const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PINCODE = /^[1-9][0-9]{5}$/;
const PHONE = /^(?:(?:\+91|0091)[\s-]*)?[6-9][0-9]{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DECIMAL = /^\d+(\.\d+)?$/;

/** Web TryParsePercentage: invariant decimal between 0 and 100. */
export const parsePercentage = (value: string): number | null => {
  const v = value.trim();
  if (!DECIMAL.test(v)) return null;
  const n = Number(v);
  return n >= 0 && n <= 100 ? n : null;
};

/** Exact-cent arithmetic so 33.33-33.33-33.34 totals exactly 100 (web uses decimal). */
const cents = (n: number) => Math.round(n * 100);

export interface EmiAnalysis {
  stages: (number | null)[];
  total: number;
  error: string | null;
}

export function analyseEmi(structure: string, booking: string): EmiAnalysis {
  const raw = structure.split('-').map((s) => s.trim());
  const stages = raw.map((s) => parsePercentage(s));
  const total = stages.reduce<number>((sum, s) => sum + (s ?? 0), 0);

  let error: string | null = null;
  if (!structure.trim()) error = 'EMI structure is required.';
  else if (raw.length < 2 || raw.length > 10) error = 'EMI structure must contain between 2 and 10 stage percentages separated by hyphens.';
  else if (stages.some((s) => s === null)) error = 'Each EMI stage must be a number between 0 and 100.';
  else if (cents(total) !== 10000) error = 'EMI stage percentages must total 100%.';
  else {
    const bookingValue = parsePercentage(booking);
    if (bookingValue !== null && cents(stages[0]!) !== cents(bookingValue)) error = 'The first EMI stage must equal Default booking.';
  }
  return { stages, total, error };
}

/** Web LeadOfficeHoursSettings.TryParseTime ("hh:mm tt") → minutes after midnight. */
export function parseTime12(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})\s*([AaPp][Mm])$/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 1 || h > 12 || min > 59) return null;
  const pm = m[3].toUpperCase() === 'PM';
  return ((h % 12) + (pm ? 12 : 0)) * 60 + min;
}

const wholeInRange = (v: string, max: number, min = 1) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max;

/** A number + Minutes/Hours pair as minutes (the web accepts decimals such as 1.5 hours); null when not a number. */
export function durationMinutes(value: string, unit: string | undefined): number | null {
  const v = value.trim();
  if (!DECIMAL.test(v)) return null;
  return Math.round(Number(v) * (unit === 'Hours' ? 60 : 1) * 100) / 100;
}

/** Settings the server saves as "number × unit": sending one without the other would change its meaning. */
const DURATION_PAIRS: [CompanySettingKey, CompanySettingKey][] = [
  ['AttendanceNoLoginGraceMinutes', 'AttendanceNoLoginGraceUnit'],
  ['BrowserIdleTimeoutMinutes', 'BrowserIdleTimeoutUnit'],
];

/** The server's `values` hold these durations in minutes; show them in the unit saved on the web. */
export function withDisplayDurations(data: CompanySettings): CompanySettings {
  if (!data?.durations) return data;
  const { attendanceNoLoginGrace: grace, browserIdleTimeout: idle } = data.durations;
  return {
    ...data,
    values: {
      ...data.values,
      ...(grace ? { AttendanceNoLoginGraceMinutes: String(grace.value), AttendanceNoLoginGraceUnit: grace.unit } : {}),
      ...(idle ? { BrowserIdleTimeoutMinutes: String(idle.value), BrowserIdleTimeoutUnit: idle.unit } : {}),
    },
  };
}

/** Changed fields → what to send: a duration always goes with its unit. */
export function withDurationUnits(fields: Partial<Record<CompanySettingKey, string>>, values: CompanySettingValues) {
  const out = { ...fields };
  DURATION_PAIRS.forEach(([number, unit]) => {
    if (out[number] === undefined && out[unit] === undefined) return;
    if (values[unit] === undefined) return; // older server: minutes only
    out[number] = values[number];
    out[unit] = values[unit];
  });
  return out;
}

export function validateField(key: CompanySettingKey, values: CompanySettingValues): string | null {
  // Not sent by this server / not visible for this role
  if (key.startsWith('AttendanceNoLoginGrace') && values.AttendanceNoLoginGraceMinutes === undefined) return null;
  const v = (values[key] ?? '').trim();
  const copy = FIELD_COPY[key];
  if (copy.required && !v) return `${copy.label} is required.`;

  switch (key) {
    case 'CompanyGST':
      return GSTIN.test(v.toUpperCase()) ? null : 'Enter a valid 15-character GSTIN, for example 22AAAAA0000A1Z5.';
    case 'CompanyPincode':
      return PINCODE.test(v) ? null : 'Pincode must be a valid 6-digit Indian pincode.';
    case 'CompanyPhone':
      return PHONE.test(v) ? null : 'Phone number must contain a valid 10-digit Indian mobile number.';
    case 'CompanyEmail':
      return EMAIL.test(v) ? null : 'Enter a valid company email address.';
    case 'CompanyMapUrl':
      return !v || /^https?:\/\/[^\s]+$/i.test(v) ? null : 'Map URL must be a valid HTTP or HTTPS link.';
    case 'GSTRate':
      return parsePercentage(v) === null ? 'GST rate must be a number between 0 and 100.' : null;
    case 'BookingPercentage':
      return parsePercentage(v) === null ? 'Default booking must be a number between 0 and 100.' : null;
    case 'EMIStructure':
      return analyseEmi(v, values.BookingPercentage ?? '').error;
    case 'LeadAssignmentMode':
      return v === 'manual' || v === 'automatic' ? null : 'Choose manual or automatic lead assignment.';
    case 'LeadAssignmentStrategy':
      return (values.LeadAssignmentMode ?? '').trim() !== 'automatic' || v === 'location' || v === 'project'
        ? null
        : 'Choose one automatic lead assignment strategy.';
    case 'LeadOfficeHoursStartTime':
      return parseTime12(v) === null ? 'Enter the office start time in 12-hour format, such as 09:00 AM.' : null;
    case 'LeadOfficeHoursEndTime': {
      const end = parseTime12(v);
      if (end === null) return 'Enter the office end time in 12-hour format, such as 06:00 PM.';
      const start = parseTime12((values.LeadOfficeHoursStartTime ?? '').trim());
      return start !== null && end <= start ? 'Office end time must be later than office start time.' : null;
    }
    case 'LeadOfficeWorkingDays':
      return v.split(',').filter((d) => d.trim()).length ? null : 'Select at least one office working day.';
    case 'LeadInactivityThresholdValue':
      return wholeInRange(v, (values.LeadInactivityThresholdUnit ?? 'Hours') === 'Minutes' ? 43200 : 720)
        ? null
        : `Lead inactivity threshold must be between 1 and ${(values.LeadInactivityThresholdUnit ?? 'Hours') === 'Minutes' ? 43200 : 720} ${(values.LeadInactivityThresholdUnit ?? 'Hours').toLowerCase()}.`;
    case 'LeadNoteEditWindowValue':
      return wholeInRange(v, (values.LeadNoteEditWindowUnit ?? 'Hours') === 'Minutes' ? 43200 : 720)
        ? null
        : `Note editing window must be between 1 and ${(values.LeadNoteEditWindowUnit ?? 'Hours') === 'Minutes' ? 43200 : 720} ${(values.LeadNoteEditWindowUnit ?? 'Hours').toLowerCase()}.`;
    case 'BrowserIdleTimeoutMinutes':
    {
      const minutes = durationMinutes(v, values.BrowserIdleTimeoutUnit);
      return minutes !== null && minutes >= 5 && minutes <= 480 ? null : 'Inactivity timeout must be between 5 minutes and 8 hours.';
    }
    case 'AttendanceNoLoginGraceMinutes': {
      const minutes = durationMinutes(v, values.AttendanceNoLoginGraceUnit);
      if (minutes === null) return 'Enter a valid no-login grace period.';
      return minutes <= 720 ? null : 'The no-login grace period cannot be more than 12 hours.';
    }
    case 'BrowserMaximumSessionDays': {
      if (!wholeInRange(v, 30, 1)) return 'Maximum session lifetime must be between 1 and 30 days.';
      const idle = durationMinutes(values.BrowserIdleTimeoutMinutes ?? '', values.BrowserIdleTimeoutUnit) ?? 0;
      return Number(v) * 24 * 60 < idle ? 'Maximum session lifetime cannot be shorter than the inactivity timeout.' : null;
    }
    case 'AttendanceRequiredHours': {
      const n = DECIMAL.test(v) ? Number(v) : NaN;
      return n > 0 && n <= 24 ? null : 'Required attendance hours must be greater than 0 and no more than 24.';
    }
    default:
      return null;
  }
}

export function validateSection(section: SettingsSection, values: CompanySettingValues) {
  const errors: Partial<Record<CompanySettingKey, string>> = {};
  section.fields.forEach((key) => {
    const error = validateField(key, values);
    if (error) errors[key] = error;
  });
  return errors;
}

export const sectionIssueCount = (section: SettingsSection, values: CompanySettingValues) =>
  Object.keys(validateSection(section, values)).length;

/**
 * The web saves all sections at once, so a save can be rejected by a field on another screen.
 * Map the server message back to the screen that owns it.
 */
export function sectionForServerMessage(message: string): SettingsSection | undefined {
  const m = message.toLowerCase();
  const rules: [RegExp, string][] = [
    [/company name|gstin|phone number|email address/, 'profile'],
    [/street address|city is|state is|pincode|map url/, 'address'],
    [/gst rate|default booking|emi/, 'financial'],
    [/attendance|no-login/, 'attendance'],
    [/prefix/, 'numbering'],
    [/lead assignment|round robin|approved-leave/, 'leadAssignment'],
    [/office (start|end) time|working day|office hours/, 'officeHours'],
    [/lead inactivity|note editing/, 'leadActivity'],
    [/inactivity timeout|session/, 'session'],
    [/logo/, 'branding'],
  ];
  const hit = rules.find(([pattern]) => pattern.test(m));
  return hit ? SETTINGS_SECTIONS.find((s) => s.id === hit[1]) : undefined;
}
