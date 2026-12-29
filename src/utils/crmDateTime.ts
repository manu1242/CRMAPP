/**
 * Dates and times shown in and sent by forms. The CRM works in India time (IST) on every phone, whatever the
 * phone's own time zone is. Values are plain strings so no conversion can move them to another day:
 *   date "yyyy-MM-dd", time "HH:mm" (24-hour), both sent as IST wall-clock "yyyy-MM-ddTHH:mm:00".
 */
const IST_OFFSET_MS = 330 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

function istParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
  };
}

/** Today and the current time in India. */
export const nowInCrm = (nowMs: number = Date.now()) => istParts(nowMs);

/** "yyyy-MM-dd" from a stored value, or null when it isn't a real calendar date. */
export function toDateValue(value?: string | null): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((value || '').trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (y < 1900 || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/** "HH:mm" from "16:30", "16:30:00", "4:30 PM", "4.30pm" or an ISO date-time; null when it isn't a time. */
export function toTimeValue(value?: string | null): string | null {
  const text = (value || '').replace(/[\u202F\u00A0]/g, ' ').trim();
  const iso = /^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2})/.exec(text);
  const m = /^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2}(?:\.\d+)?)?\s*([ap])?\.?(?:m\.?)?$/i.exec(iso ? iso[1] : text);
  if (!m || (!m[2] && !m[3])) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2] || 0);
  if (minute > 59) return null;
  if (m[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  } else if (hour > 23) return null;
  return `${pad(hour)}:${pad(minute)}`;
}

/** Date and time parts of a stored value. A midnight time means "no time was chosen". */
export function splitDateTime(date?: string | null, time?: string | null): { date: string; time: string } {
  const fromDate = /T\d{2}:\d{2}/.test(date || '') ? toTimeValue(date) : null;
  return { date: toDateValue(date) ?? '', time: toTimeValue(time) ?? (fromDate && fromDate !== '00:00' ? fromDate : '') };
}

/** "24 Dec 2026" */
export function formatDateValue(value?: string | null): string {
  const date = toDateValue(value);
  if (!date) return '';
  const [y, m, d] = date.split('-');
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`;
}

/** "04:30 PM" */
export function formatTimeValue(value?: string | null): string {
  const time = toTimeValue(value);
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  return `${pad(h % 12 || 12)}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** IST wall-clock value for the API: "2026-12-24T16:30:00" (no zone; the server reads it as IST). */
export const toApiDateTime = (date: string, time: string) => `${date}T${time}:00`;

export const isPast = (date: string, time: string, nowMs: number = Date.now()) => {
  const now = nowInCrm(nowMs);
  return `${date}T${time}` < `${now.date}T${now.time}`;
};

/** First sensible reminder: the next full hour between 10 AM and 6 PM, today or tomorrow. */
export function suggestedSchedule(nowMs: number = Date.now()): { date: string; time: string } {
  const now = nowInCrm(nowMs);
  const nextHour = Number(now.time.slice(0, 2)) + 1;
  if (nextHour <= 18) return { date: now.date, time: `${pad(Math.max(nextHour, 10))}:00` };
  return { date: nowInCrm(nowMs + 86400000).date, time: '10:00' };
}

/** Message to show, or null when the schedule can be saved. */
export function scheduleError(
  date: string,
  time: string,
  options: { allowPast?: boolean; unchangedFrom?: { date: string; time: string } } = {},
  nowMs: number = Date.now()
): string | null {
  if (!toDateValue(date)) return 'Choose a date.';
  if (!toTimeValue(time)) return 'Choose a time.';
  const same = options.unchangedFrom?.date === date && options.unchangedFrom?.time === time;
  if (!options.allowPast && !same && isPast(date, time, nowMs)) return 'Choose a date and time in the future.';
  return null;
}

/** Same rule as the server: a closed follow-up has no reminder, so it needs no date (one still to come loses it). */
export const isClosedStatus = (status?: string | null) => /completed|cancel|closed|done/i.test(status || '');

/** Same rule as the server: a finished or cancelled follow-up may keep a past date. */
export const allowsPastSchedule = (status?: string | null, stage?: string | null) =>
  isClosedStatus(status) || /done|booked|closed/i.test(stage || '');
