import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ReportsService } from '../services/ReportsService';
import {
  AgentTargetRequest,
  AnalyticsTargetsRequest,
  CustomReportRunRequest,
  CustomReportSaveRequest,
  LeadActivityDocument,
  LeadActivityEvent,
  ReportFilterValues,
  ReportRow,
  StandardReportKey,
} from '../models/ReportTypes';

const STALE = 60 * 1000;

/** The UI-only quick-range tag must not split the cache (Last 7 days and the same hand-picked range are one query). */
const keyFilters = ({ chip: _chip, ...rest }: ReportFilterValues) => rest;

export const reportKeys = {
  all: ['reports'] as const,
  menu: () => [...reportKeys.all, 'menu'] as const,
  report: (key: StandardReportKey, filters: ReportFilterValues) => [...reportKeys.all, key, keyFilters(filters)] as const,
  agent: (agentId: number, filters: ReportFilterValues) => [...reportKeys.all, 'agent', agentId, keyFilters(filters)] as const,
  timeline: (leadId: number, tab: 'events' | 'documents', filters: ReportFilterValues) =>
    [...reportKeys.all, 'timeline', leadId, tab, keyFilters(filters)] as const,
  analytics: (filters: ReportFilterValues) => [...reportKeys.all, 'analytics', keyFilters(filters)] as const,
  custom: () => [...reportKeys.all, 'custom'] as const,
};

/** Which reports this user can open/export — same check as the web sidebar. */
export function useReportsMenu() {
  return useQuery({
    queryKey: reportKeys.menu(),
    queryFn: ({ signal }) => ReportsService.getMenu(signal),
    select: (res) => res.data,
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Infinite scroll over the web's server pages (25 rows each).
 * KPIs, charts, filter options and resolved dates come from the first page (identical on every page).
 * The previous result stays on screen while a new filter loads.
 */
export function useStandardReport(key: StandardReportKey, filters: ReportFilterValues) {
  const query = useInfiniteQuery({
    queryKey: reportKeys.report(key, filters),
    queryFn: ({ pageParam, signal }) => ReportsService.getReport(key, filters, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => {
      const pagination = last.data.tables[0]?.pagination;
      return pagination && pagination.pageNumber < pagination.totalPages ? pagination.pageNumber + 1 : undefined;
    },
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });

  const first = query.data?.pages[0]?.data;
  const table = first?.tables[0];
  const rows: ReportRow[] = query.data?.pages.flatMap((page) => page.data.tables[0]?.rows ?? []) ?? [];
  /** Web charts are drawn from the rows of the page on screen; page 1 is the web's default view. */
  const firstPageRows: ReportRow[] = table?.rows ?? [];

  return { ...query, page: first, table, rows, firstPageRows };
}

export function useAgentPerformanceDetails(agentId: number, filters: ReportFilterValues) {
  return useQuery({
    queryKey: reportKeys.agent(agentId, filters),
    queryFn: ({ signal }) => ReportsService.getAgentDetails(agentId, filters, signal),
    select: (res) => res.data,
    enabled: agentId > 0,
    staleTime: STALE,
  });
}

export function useSaveAgentTarget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: AgentTargetRequest) => ReportsService.saveAgentTarget(request),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...reportKeys.all, 'agent-performance'] }),
  });
}

/**
 * Lead activity timeline. The web pages events and documents independently
 * (eventsPage / documentsPage), so each tab is its own infinite list.
 */
export function useLeadTimeline(leadId: number, tab: 'events' | 'documents', filters: ReportFilterValues) {
  const query = useInfiniteQuery({
    queryKey: reportKeys.timeline(leadId, tab, filters),
    queryFn: ({ pageParam, signal }) =>
      ReportsService.getLeadTimeline(
        leadId,
        filters,
        tab === 'events' ? { eventsPage: pageParam, documentsPage: 1 } : { eventsPage: 1, documentsPage: pageParam },
        signal
      ),
    initialPageParam: 1,
    getNextPageParam: (last) => {
      const pagination = tab === 'events' ? last.data.eventsPagination : last.data.documentsPagination;
      return pagination.pageNumber < pagination.totalPages ? pagination.pageNumber + 1 : undefined;
    },
    enabled: leadId > 0,
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });

  const detail = query.data?.pages[0]?.data;
  const events: LeadActivityEvent[] =
    tab === 'events' ? query.data?.pages.flatMap((page) => page.data.events) ?? [] : [];
  const documents: LeadActivityDocument[] =
    tab === 'documents' ? query.data?.pages.flatMap((page) => page.data.documents) ?? [] : [];

  return { ...query, detail, events, documents };
}

/* ── 360° Analytics / My Targets ───────────────────────────────────────── */

export function useAnalytics(filters: ReportFilterValues) {
  return useQuery({
    queryKey: reportKeys.analytics(filters),
    queryFn: ({ signal }) => ReportsService.getAnalytics(filters, signal),
    select: (res) => res.data,
    placeholderData: keepPreviousData,
    staleTime: STALE,
  });
}

const invalidateAnalytics = (queryClient: ReturnType<typeof useQueryClient>) =>
  queryClient.invalidateQueries({ queryKey: [...reportKeys.all, 'analytics'] });

export function useSaveAnalyticsTargets() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: AnalyticsTargetsRequest) => ReportsService.saveAnalyticsTargets(request),
    onSuccess: () => invalidateAnalytics(queryClient),
  });
}

export function useAssignAnalyticsLead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ leadId, agentId }: { leadId: number; agentId: number }) => ReportsService.assignLead(leadId, agentId),
    onSuccess: () => invalidateAnalytics(queryClient),
  });
}

/* ── Custom report builder ─────────────────────────────────────────────── */

export function useCustomReportBuilder() {
  return useQuery({
    queryKey: reportKeys.custom(),
    queryFn: ({ signal }) => ReportsService.getCustomBuilder(signal),
    select: (res) => res.data,
    staleTime: STALE,
  });
}

export function useRunCustomReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: CustomReportRunRequest) => ReportsService.runCustomReport(request),
    onSuccess: (_res, request) => {
      // Running a saved report updates its "last run" count on the server (web behaviour).
      if (request.reportId) queryClient.invalidateQueries({ queryKey: reportKeys.custom() });
    },
  });
}

export function useSaveCustomReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: CustomReportSaveRequest) => ReportsService.saveCustomReport(request),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reportKeys.custom() }),
  });
}

export function useDeleteCustomReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reportId: number) => ReportsService.deleteCustomReport(reportId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reportKeys.custom() }),
  });
}
