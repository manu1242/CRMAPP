import {
  Layers,
  Users,
  Clock,
  IndianRupee,
  Activity,
  SlidersHorizontal,
  BarChart3,
  Award,
  Timer,
} from 'lucide-react-native';
import { ReportKey, StandardReportKey } from './models/ReportTypes';

export const reportRoute = (key: ReportKey) => `/admin/reports/${key}`;

/** Short mobile names (the full web titles are long). */
export const REPORT_SHORT_NAMES: Record<ReportKey, string> = {
  'lead-source': 'Lead & Source',
  'agent-performance': 'Agent Matrix',
  analytics: '360° Analytics',
  'response-followup': 'Response',
  'bookings-revenue': 'Bookings',
  'lead-activity': 'Lead Activity',
  'custom-builder': 'Custom Builder',
  'lead-office-hours': 'Office Hours',
};

/** Tile icon + accent per report (home grid and screen headers). */
export const REPORT_VISUALS: Record<ReportKey, { icon: any; color: string }> = {
  'lead-source': { icon: Layers, color: '#0ea5e9' },
  'agent-performance': { icon: Users, color: '#8b5cf6' },
  analytics: { icon: BarChart3, color: '#10b981' },
  'response-followup': { icon: Clock, color: '#f59e0b' },
  'bookings-revenue': { icon: IndianRupee, color: '#14b8a6' },
  'lead-activity': { icon: Activity, color: '#ec4899' },
  'custom-builder': { icon: SlidersHorizontal, color: '#6366f1' },
  'lead-office-hours': { icon: Timer, color: '#0284c7' },
};

/** "My Targets" (staff view of 360° Analytics) uses the web's award icon. */
export const MY_TARGETS_ICON = Award;

/**
 * Web default period per report when the form is opened (ReportsController):
 * LeadSource / AgentPerformance → today, LeadActivity list → all, Analytics → today, the rest → month.
 */
export const DEFAULT_PERIODS: Record<StandardReportKey | 'analytics', string> = {
  'lead-source': 'today',
  'agent-performance': 'today',
  'response-followup': 'month',
  'bookings-revenue': 'month',
  'lead-activity': 'all',
  analytics: 'today',
};

export const DEFAULT_TIMELINE_PERIOD = 'all';
export const DEFAULT_SLA_MINUTES = 15;

/** Web Analytics.cshtml period dropdown. */
export const ANALYTICS_PERIODS = ['all', 'today', 'yesterday', 'week', 'month', 'custom'];

/** Period labels — Views/Reports/_Filters.cshtml, LeadActivity.cshtml and Analytics.cshtml. */
export const PERIOD_LABELS: Record<string, string> = {
  all: 'All time',
  today: 'Today',
  yesterday: 'Yesterday',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  week: 'This week',
  month: 'This month',
  quarter: 'This quarter',
  year: 'This year',
  custom: 'Custom',
};

/** Semantic chart / status colours (readable in light and dark). */
export const TONES = {
  blue: '#3b82f6',
  teal: '#14b8a6',
  green: '#10b981',
  purple: '#8b5cf6',
  amber: '#f59e0b',
  red: '#ef4444',
  pink: '#ec4899',
  slate: '#94a3b8',
};

/** Web KPI tone names → colours. */
export const KPI_TONES: Record<string, string> = {
  blue: TONES.blue,
  teal: TONES.teal,
  purple: TONES.purple,
  amber: TONES.amber,
  red: TONES.red,
};

/** Categorical palette for source donuts / legends. */
export const SERIES_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16', '#06b6d4'];

export const tint = (hex: string, alpha = 0.14) =>
  `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0')}`;

export const REPORT_STRINGS = {
  home: 'Reports',
  empty: 'No data for this period',
  emptyHint: 'Try another date range or clear filters.',
  errorTitle: "Couldn't load",
  retry: 'Retry',
  filters: 'Filters',
  apply: 'Apply',
  reset: 'Reset',
  loadingMore: 'Loading…',
  noReports: 'No reports are enabled for your role.',
};
