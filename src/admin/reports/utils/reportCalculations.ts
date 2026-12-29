/**
 * Every calculation the web does OUTSIDE the server-side report code, ported 1:1 so the app shows the same numbers:
 *   - Views/Reports/Report.cshtml (Razor): CountCell / MoneyCell / CompletedFollowUps, chart widths and funnel rates
 *   - Views/Reports/Analytics.cshtml (browser JS): 360° KPI strips, target portal, agent lead pills
 * KPI values, table cells and labels are NOT recalculated here — they come from the web controller as-is.
 */
import {
  AgentPerformanceAnalytics,
  AnalyticsAgent,
  AnalyticsLead,
  AnalyticsPayload,
  BookingsRevenueAnalytics,
  LeadActivityAnalytics,
  QuickRange,
  ReportFilterValues,
  ReportKpi,
  ReportRow,
  ResponseFollowUpAnalytics,
} from '../models/ReportTypes';
import { PERIOD_LABELS } from '../constants';

/* ── Dates (the web computes every period in Asia/Kolkata — IndianTime.Now) ───────────────── */

const IST_OFFSET_MS = 330 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, '0');

/** Today's date in India as yyyy-MM-dd, whatever the phone's own time zone is. */
export function istTodayIso(): string {
  const d = new Date(Date.now() + IST_OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/**
 * Last 7 / 30 days have no web preset, so they are sent as the web's "Custom range"
 * (from = today − 6 / − 29, to = today), which the server resolves exactly like the web form.
 */
export function quickRangeFilters(range: QuickRange): Pick<ReportFilterValues, 'period' | 'chip' | 'from' | 'to'> {
  const today = istTodayIso();
  return { period: 'custom', chip: range, from: addDaysIso(today, range === '7d' ? -6 : -29), to: today };
}

/**
 * Period choices of the Filters sheet: the web's periods for this report, with Last 7 / 30 days right after
 * Today / Yesterday and Custom last.
 */
export function periodOptions(webPeriods: string[]): string[] {
  const list: string[] = [];
  webPeriods.forEach((p) => {
    if (p === 'custom') return;
    list.push(p);
    if (p === (webPeriods.includes('yesterday') ? 'yesterday' : 'today')) list.push('7d', '30d');
  });
  if (webPeriods.includes('custom')) list.push('custom');
  return list;
}

/** The period option that is selected for these filters. */
export const selectedPeriod = (filters: ReportFilterValues) => filters.chip ?? filters.period;

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (iso: string) => `${iso.slice(8, 10)} ${MONTHS_SHORT[Number(iso.slice(5, 7)) - 1] ?? ''}`;

/** "Today", "Last 7 days", "24 Nov – 30 Nov"… — the active period shown under the report title. */
export function periodLabel(filters: ReportFilterValues): string {
  if (filters.chip) return PERIOD_LABELS[filters.chip];
  if (filters.period === 'custom' && filters.from && filters.to) return `${shortDate(filters.from)} – ${shortDate(filters.to)}`;
  return PERIOD_LABELS[filters.period] ?? filters.period;
}

/* ── Number formatting (Indian style) ────────────────────────────────────────────────────── */

/** 1234567 → "12,34,567" (lakh / crore grouping). */
function indianGroup(intDigits: string): string {
  if (intDigits.length <= 3) return intDigits;
  const last3 = intDigits.slice(-3);
  const rest = intDigits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

/** Full rupees, no decimals: ₹1,25,000 (web FormatMoney = "₹{amount:N0}", grouped the Indian way). */
export function formatINR(amount: number): string {
  const rounded = Math.round(Math.abs(amount));
  return `${amount < 0 ? '-' : ''}₹${indianGroup(String(rounded))}`;
}

/** Compact rupees for charts and lists: ₹85,000 · ₹1.2L · ₹3.4Cr. */
export function formatINRCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  const one = (v: number) => (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '');
  if (abs >= 1e7) return `${sign}₹${one(abs / 1e7)}Cr`;
  if (abs >= 1e5) return `${sign}₹${one(abs / 1e5)}L`;
  return formatINR(amount);
}

/** Web 360° values are in crores (₹ Cr): "₹2.50 Cr" style becomes the same compact rupee format as everywhere else. */
export const formatCr = (crores: number) => formatINRCompact(crores * 1e7);

/** Re-groups every "₹1,250,000" inside a web display string the Indian way ("₹12,50,000"). The amount never changes. */
export function indianizeMoneyText(text: string): string {
  return text.replace(/₹\s?([\d,]+)(\.\d+)?/g, (_m, digits: string, fraction?: string) =>
    `₹${indianGroup(digits.replace(/,/g, ''))}${fraction ?? ''}`
  );
}

export const formatCount = (n: number) => indianGroup(String(Math.round(n)));

/** "12.5%" — one decimal, like the web's "0.0" format. */
export const formatPercent = (value: number) => `${value.toFixed(1)}%`;

/* ── Rounding exactly like the web ───────────────────────────────────────────────────────── */

/**
 * C# Math.Round(numerator * 100m / denominator, 1) — decimal maths with banker's rounding (to even).
 * Done with integers so there is no floating-point drift. Returns 0 when the denominator is 0 (web `== 0 ? 0m`).
 */
export function rateRounded(numerator: number, denominator: number): number {
  if (!denominator) return 0;
  const scaled = numerator * 1000; // tenths of a percent
  let q = Math.floor(scaled / denominator);
  const rem = scaled - q * denominator;
  const twice = rem * 2;
  if (twice > denominator || (twice === denominator && q % 2 !== 0)) q += 1;
  return q / 10;
}

/** Same as rateRounded for decimal money values (web bookedCollectionRate). */
export function moneyRateRounded(numerator: number, denominator: number): number {
  if (!denominator) return 0;
  const tenths = (numerator * 1000) / denominator;
  const floor = Math.floor(tenths);
  const diff = tenths - floor;
  const eps = 1e-9;
  let q = floor;
  if (diff > 0.5 + eps || (Math.abs(diff - 0.5) <= eps && floor % 2 !== 0)) q += 1;
  return q / 10;
}

/** Web JS safePercentage(value, total) — whole number, capped at 100 (360° Analytics). */
export const safePercentage = (value: number, total: number) =>
  total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;

/* ── Table cell parsing (Report.cshtml CountCell / MoneyCell / CompletedFollowUps) ──────── */

export const cell = (row: ReportRow, index: number) => row.cells[index] ?? '';

export function countCell(row: ReportRow, index: number): number {
  const value = Number(cell(row, index).replace(/,/g, '').trim());
  return Number.isFinite(value) ? Math.trunc(value) : 0;
}

export function moneyCell(row: ReportRow, index: number): number {
  const value = Number(cell(row, index).replace('₹', '').replace(/,/g, '').trim());
  return Number.isFinite(value) ? value : 0;
}

/** "12/30 (40.0%)" → 12 */
export function completedFollowUps(row: ReportRow): number {
  const value = cell(row, 4);
  const separator = value.indexOf('/');
  if (separator < 0) return 0;
  const completed = Number(value.slice(0, separator).replace(/,/g, '').trim());
  return Number.isFinite(completed) ? completed : 0;
}

/** Report.cshtml AgentInitials(name). */
export function agentInitials(name?: string | null): string {
  if (!name || !name.trim() || name.toLowerCase() === 'unassigned') return '?';
  const words = name.split(' ').filter(Boolean);
  if (words.length > 1) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  const capitals = name.split('').filter((ch) => ch >= 'A' && ch <= 'Z').slice(0, 2);
  return capitals.length > 1 ? capitals.join('') : name.slice(0, 2).toUpperCase();
}

const isUnassignedName = (name?: string | null) => (name ?? '').toLowerCase() === 'unassigned';

/** Table rows without the web's "TOTAL" summary row. */
export const dataRows = (rows: ReportRow[]) => rows.filter((row) => !row.isSummary);

/* ── KPI "vs previous period" (web CompareCount / FormatMoneyChange notes) ──────────────── */

export interface KpiDelta {
  direction: 'up' | 'down' | 'flat';
  text: string;
}

/** Reads the comparison the web already wrote into a KPI note. Returns null for notes without a comparison. */
export function kpiDelta(kpi: ReportKpi): KpiDelta | null {
  const note = kpi.note?.trim() ?? '';
  let match = note.match(/^([+-]?[\d,]+) vs previous period/i);
  if (match) {
    const value = Number(match[1].replace(/,/g, ''));
    return {
      direction: value > 0 ? 'up' : value < 0 ? 'down' : 'flat',
      text: value === 0 ? 'Same as before' : `${formatCount(Math.abs(value))} vs prev`,
    };
  }
  match = note.match(/^([\d,]+) more than previous period/i);
  if (match) return { direction: 'up', text: `${match[1]} vs prev` };
  match = note.match(/^([↑↓])\s*(₹[\d,]+)/);
  if (match) return { direction: match[1] === '↑' ? 'up' : 'down', text: `${indianizeMoneyText(match[2])} vs prev` };
  return null;
}

/* ── Lead & source (Report.cshtml: "Lead Distribution by Source & Stage" + funnel) ──────── */

export interface SourceSlice {
  name: string;
  count: number;
  assigned: number;
  unassigned: number;
  booked: number;
  conversion: string;
}

export function leadSourceChart(rows: ReportRow[]) {
  const sources: SourceSlice[] = dataRows(rows).map((row) => ({
    name: cell(row, 0) || 'Unknown',
    count: countCell(row, 1),
    assigned: countCell(row, 2),
    unassigned: countCell(row, 3),
    booked: countCell(row, 9),
    conversion: cell(row, 10),
  }));
  const totalLeads = sources.reduce((sum, s) => sum + s.count, 0);
  const totalAssigned = sources.reduce((sum, s) => sum + s.assigned, 0);
  const totalBooked = sources.reduce((sum, s) => sum + s.booked, 0);
  return {
    sources,
    totalLeads,
    totalAssigned,
    totalBooked,
    assignedRate: rateRounded(totalAssigned, totalLeads),
    bookedRate: rateRounded(totalBooked, totalLeads),
  };
}

/* ── Agent matrix (Report.cshtml: "Leads & Booked Value by Agent" + SLA funnel) ────────── */

export interface AgentBar {
  name: string;
  assigned: number;
  bookings: number;
  completed: number;
  bookedValue: number;
}

export function agentChart(rows: ReportRow[]) {
  const agents: AgentBar[] = dataRows(rows).map((row) => {
    const name = cell(row, 0) || 'Unassigned';
    return {
      name,
      assigned: isUnassignedName(name) ? 0 : countCell(row, 1),
      bookings: countCell(row, 6),
      completed: completedFollowUps(row),
      bookedValue: moneyCell(row, 8),
    };
  });
  const maxTotal = Math.max(0, ...agents.map((a) => a.assigned + a.bookings + a.completed));
  return { agents, maxTotal };
}

export function agentFunnel(a: AgentPerformanceAnalytics) {
  return {
    slaRate: rateRounded(a.responseInSlaCount, a.leadCount),
    assignedBookingRate: rateRounded(a.bookedLeadCount, a.assignedLeadCount),
  };
}

/* ── Response & follow-up (Report.cshtml: "Action Queue Breakdown" + bottleneck funnel) ─── */

export function responseChart(a: ResponseFollowUpAnalytics) {
  return {
    maxCount: Math.max(0, ...a.sources.map((s) => s.leadCount)),
    attemptRate: rateRounded(a.callAttemptCount, a.totalLeads),
  };
}

/* ── Bookings & revenue (Report.cshtml: "Booked Value vs Cash Collected" + collection funnel) */

export function bookingChart(a: BookingsRevenueAnalytics) {
  const maxBooked = Math.max(0, ...a.rows.map((r) => r.bookedValue));
  const totalBooked = a.rows.reduce((sum, r) => sum + r.bookedValue, 0);
  const totalCollected = a.rows.reduce((sum, r) => sum + r.cashReceived, 0);
  const rows = a.rows.map((row) => {
    const collectedWidth = maxBooked === 0 ? 0 : (row.cashReceived * 100) / maxBooked;
    const outstandingRaw = maxBooked === 0 ? 0 : (row.outstanding * 100) / maxBooked;
    return {
      ...row,
      collectedWidth,
      outstandingWidth: Math.min(Math.max(0, 100 - collectedWidth), outstandingRaw),
    };
  });
  return { rows, collectionRate: moneyRateRounded(totalCollected, totalBooked) };
}

/* ── Lead activity (Report.cshtml: "Activity Overview by Source & Stage" + summary) ─────── */

export function activityChart(a: LeadActivityAnalytics | null, rows: ReportRow[]) {
  const leadCount = a?.leadCount ?? dataRows(rows).length;
  const withActivity = a?.withActivityCount ?? dataRows(rows).filter((r) => r.hasActivity).length;
  return {
    leadCount,
    withActivity,
    noActivity: Math.max(0, leadCount - withActivity),
    activityRate: rateRounded(withActivity, leadCount),
    maxCount: Math.max(0, ...(a?.sources ?? []).map((s) => s.leadCount)),
  };
}

/* ── 360° Analytics (Analytics.cshtml renderTopKpiCards) ─────────────────────────────────── */

export interface InsightKpi {
  label: string;
  value: string;
  caption: string;
}

const byDesc = <T,>(list: T[], key: (item: T) => number) => [...list].sort((a, b) => key(b) - key(a));
const sum = <T,>(list: T[], key: (item: T) => number) => list.reduce((total, item) => total + key(item), 0);

export function analyticsAgentKpis(data: AnalyticsPayload): InsightKpi[] {
  const { agents, summary } = data;
  const totalAssigned = sum(agents, (a) => a.assignedLeads);
  const totalClosed = sum(agents, (a) => a.leadsClosed);
  const totalTarget = sum(agents, (a) => a.leadsTarget);
  const revAchieved = sum(agents, (a) => a.revenueAchievedCr);
  const revTarget = sum(agents, (a) => a.revenueTargetCr);
  const revPending = sum(agents, (a) => a.revenuePendingCr);
  const active = agents.filter((a) => a.adminStatus === 'Active').length;
  const top = byDesc(agents, (a) => a.performanceScore)[0];
  const pending = summary.pendingFollowUpCount ?? sum(agents, (a) => a.followupCount);
  const stopped = summary.droppedLeadCount ?? data.leads.filter((l) => l.stage === 'Stopped').length;
  return [
    {
      label: 'Assigned leads',
      value: formatCount(totalAssigned),
      caption: `+${summary.unassignedLeadCount ?? data.unassigned.length} unassigned · ${active} active agents`,
    },
    {
      label: 'Conversions',
      value: `${totalClosed} / ${totalTarget}`,
      caption: `${safePercentage(totalClosed, totalAssigned)}% conv.${top ? ` · Top ${top.name}` : ''}`,
    },
    {
      label: 'Revenue',
      value: formatCr(revAchieved),
      caption: `of ${formatCr(revTarget)} · ${safePercentage(revAchieved, revTarget)}% met · ${formatCr(revPending)} pending`,
    },
    {
      label: 'Follow-ups pending',
      value: formatCount(pending),
      caption: `${stopped} stopped · ${sum(agents, (a) => a.unfollowedCount)} unfollowed`,
    },
  ];
}

export function analyticsPropertyKpis(data: AnalyticsPayload): InsightKpi[] {
  const p = data.properties;
  const enquiries = sum(p, (x) => x.enquiries);
  const visits = sum(p, (x) => x.siteVisits);
  const bookings = sum(p, (x) => x.bookings);
  const revenue = sum(p, (x) => x.achievedCr);
  const topRevenue = byDesc(p, (x) => x.achievedCr)[0];
  return [
    { label: 'Enquiries', value: formatCount(enquiries), caption: `${p.length} projects` },
    {
      label: 'Bookings',
      value: formatCount(bookings),
      caption: `${safePercentage(bookings, enquiries)}% conv. · ${safePercentage(bookings, visits)}% visit-to-book`,
    },
    { label: 'Pending deals', value: formatCount(sum(p, (x) => x.pending)), caption: `${formatCr(sum(p, (x) => x.pendingCr))} pending` },
    {
      label: 'Revenue',
      value: formatCr(revenue),
      caption: topRevenue ? `${topRevenue.name} · ${safePercentage(topRevenue.achievedCr, revenue)}% share` : '—',
    },
  ];
}

export function analyticsActivityKpis(data: AnalyticsPayload): InsightKpi[] {
  const a = data.agents;
  const topCaller = byDesc(a, (x) => x.callsMade)[0];
  const latest = byDesc(a, (x) => Date.parse(x.lastActivityAt || '') || 0)[0];
  const inactive = a.filter((x) => x.adminStatus === 'Inactive').length;
  const pending = data.summary.pendingFollowUpCount ?? sum(a, (x) => x.followupCount);
  return [
    { label: 'Calls', value: formatCount(sum(a, (x) => x.callsMade)), caption: topCaller ? `Top ${topCaller.name} (${topCaller.callsMade})` : '—' },
    { label: 'WhatsApp', value: formatCount(sum(a, (x) => x.whatsappSent)), caption: 'Logged engagements' },
    { label: 'Follow-ups done', value: formatCount(sum(a, (x) => x.followupsCompleted)), caption: `${pending} pending${latest ? ` · Last ${latest.name}` : ''}` },
    { label: 'Active agents', value: `${a.filter((x) => x.activeDaysMonth > 0).length} / ${a.length}`, caption: `${inactive} inactive` },
  ];
}

export function analyticsLeadKpis(data: AnalyticsPayload): InsightKpi[] {
  const { summary, leads, agents } = data;
  const total = summary.totalLeadCount ?? leads.length;
  const converted = summary.confirmedBookingCount ?? leads.filter((l) => l.stage === 'Converted').length;
  const due = summary.pendingFollowUpCount ?? leads.filter((l) => l.followupRequired).length;
  return [
    { label: 'Leads', value: formatCount(total), caption: `${converted} converted` },
    { label: 'Lead → booking', value: `${safePercentage(converted, total)}%`, caption: `${converted} bookings` },
    {
      label: 'Site visits',
      value: formatCount(sum(agents, (x) => x.siteVisitsDone)),
      caption: `${leads.filter((l) => l.siteVisitsCount > 1).length} repeat visits`,
    },
    { label: 'Follow-ups due', value: formatCount(due), caption: `${leads.filter((l) => l.stage === 'No Follow-up').length} overdue` },
  ];
}

/* ── 360° target portal (Analytics.cshtml renderAgentTargetsPortal / renderAdminTargetsControl) */

export function agentTargetProgress(ag: AnalyticsAgent) {
  const remLeads = Math.max(0, ag.leadsTarget - ag.leadsClosed);
  const remVisits = Math.max(0, ag.siteVisitTarget - ag.siteVisitsDone);
  const remBookings = Math.max(0, ag.bookingTarget - ag.bookingsDone);
  const remRevCr = Math.max(0, +(ag.revenueTargetCr - ag.revenueAchievedCr).toFixed(2));
  const bookingsPct = safePercentage(ag.bookingsDone, ag.bookingTarget);
  const revPct = safePercentage(ag.revenueAchievedCr, ag.revenueTargetCr);
  const hasTargets = ag.bookingTarget > 0 || ag.revenueTargetCr > 0 || ag.leadsTarget > 0 || ag.siteVisitTarget > 0;
  const isAchieved =
    (ag.bookingTarget > 0 || ag.revenueTargetCr > 0) &&
    (ag.bookingTarget === 0 || remBookings === 0) &&
    (ag.revenueTargetCr === 0 || remRevCr === 0);
  return {
    remLeads,
    remVisits,
    remBookings,
    remRevCr,
    leadsPct: safePercentage(ag.leadsClosed, ag.leadsTarget),
    visitsPct: safePercentage(ag.siteVisitsDone, ag.siteVisitTarget),
    bookingsPct,
    revPct,
    conversionRate: ag.assignedLeads > 0 ? ((ag.leadsClosed / ag.assignedLeads) * 100).toFixed(1) : '0.0',
    hasTargets,
    isAchieved,
    isAlmostThere: !isAchieved && (bookingsPct >= 75 || revPct >= 75),
  };
}

/** Admin quota ledger "Achieved" badge. */
export const isQuotaDone = (ag: AnalyticsAgent) =>
  (ag.bookingTarget > 0 || ag.revenueTargetCr > 0) && ag.bookingsDone >= ag.bookingTarget && ag.revenueAchievedCr >= ag.revenueTargetCr;

/** Agent drill-down lead pills (Analytics.cshtml openAgentDrillDown → pills). */
export function agentLeadPills(ag: AnalyticsAgent) {
  return [
    { key: 'ALL', label: 'All', count: ag.assignedLeads },
    { key: 'New', label: 'New', count: ag.newLeadsCount },
    { key: 'Follow-up', label: 'Follow-up', count: ag.followupCount },
    { key: 'Contacted', label: 'Contacted', count: ag.contactedCount },
    { key: 'TODAY', label: 'Today', count: ag.todayCount },
    { key: 'YESTERDAY', label: 'Yesterday', count: ag.yesterdayCount },
    { key: 'No Follow-up', label: 'No follow-up', count: ag.unfollowedCount },
    { key: 'Stopped', label: 'Stopped', count: ag.stoppedCount },
  ];
}

/** Analytics.cshtml renderAgentFilteredLeads() pill rule. */
export function matchesAgentLeadPill(lead: AnalyticsLead, pill: string): boolean {
  if (pill === 'ALL') return true;
  if (pill === 'TODAY') return lead.dayTag === 'Today';
  if (pill === 'YESTERDAY') return lead.dayTag === 'Yesterday';
  if (pill === 'Follow-up') return lead.hasPendingFollowUp === true;
  if (pill === 'Stopped') return lead.isDropped === true;
  return lead.stage === pill;
}
