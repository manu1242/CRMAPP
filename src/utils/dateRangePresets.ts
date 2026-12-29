/**
 * Created-date presets for list filters (the web pages use a From / To date pair; on mobile the
 * common ranges are offered as chips and sent as the same from/to dates, yyyy-MM-dd).
 */
export type DatePreset = 'all' | 'today' | '7d' | '30d' | 'month' | 'lastMonth' | 'year';

export const DATE_PRESET_OPTIONS: { value: DatePreset; label: string }[] = [
  { value: 'all', label: 'Any time' },
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: 'lastMonth', label: 'Last month' },
  { value: 'year', label: 'This year' },
];

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function presetToRange(p: DatePreset): { from?: string; to?: string } {
  const now = new Date();
  switch (p) {
    case 'today':
      return { from: isoDate(now), to: isoDate(now) };
    case '7d':
    case '30d': {
      const from = new Date(now);
      from.setDate(now.getDate() - (p === '7d' ? 6 : 29));
      return { from: isoDate(from), to: isoDate(now) };
    }
    case 'month':
      return { from: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), to: isoDate(now) };
    case 'lastMonth':
      return {
        from: isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: isoDate(new Date(now.getFullYear(), now.getMonth(), 0)),
      };
    case 'year':
      return { from: isoDate(new Date(now.getFullYear(), 0, 1)), to: isoDate(now) };
    default:
      return {};
  }
}

export const presetLabel = (p: DatePreset) => DATE_PRESET_OPTIONS.find((o) => o.value === p)?.label ?? 'Any time';
