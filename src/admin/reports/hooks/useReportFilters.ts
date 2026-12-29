import { useCallback, useMemo, useState } from 'react';
import { ReportFilterValues } from '../models/ReportTypes';

const COUNTED: (keyof ReportFilterValues)[] = [
  'agentId',
  'source',
  'stage',
  'propertyId',
  'leadStatus',
  'search',
  'slaMinutes',
  'eventType',
];

/**
 * Filter state of one report screen. Every filter, including the period, is edited in the Filters sheet;
 * `filterCount` (badge on the filter icon) counts each filter that differs from the web default.
 */
export function useReportFilters(defaults: ReportFilterValues) {
  const [filters, setFilters] = useState<ReportFilterValues>(defaults);
  const [sheetOpen, setSheetOpen] = useState(false);

  const applySheet = useCallback((value: ReportFilterValues) => {
    setFilters(value);
    setSheetOpen(false);
  }, []);

  const filterCount = useMemo(() => {
    const periodChanged = filters.period !== defaults.period || !!filters.chip;
    const others = COUNTED.filter((key) => filters[key] != null && filters[key] !== '' && filters[key] !== defaults[key]).length;
    return others + (periodChanged ? 1 : 0);
  }, [filters, defaults]);

  return {
    filters,
    setFilters,
    applySheet,
    filterCount,
    sheetOpen,
    openSheet: () => setSheetOpen(true),
    closeSheet: () => setSheetOpen(false),
  };
}
