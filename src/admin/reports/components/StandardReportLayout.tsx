import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { REPORT_SHORT_NAMES, REPORT_VISUALS } from '../constants';
import { ReportFilterValues, ReportPage, ReportRow, StandardReportKey } from '../models/ReportTypes';
import { useStandardReport } from '../hooks/useReports';
import { useReportFilters } from '../hooks/useReportFilters';
import { ReportsService, reportErrorMessage } from '../services/ReportsService';
import { cell, periodLabel } from '../utils/reportCalculations';
import { ReportFilterOptions, ReportFilterSheet } from './ReportFilterSheet';
import {
  BottomSheet,
  DetailList,
  EmptyState,
  ErrorState,
  KpiGrid,
  ListCard,
  LoadMoreFooter,
  ReportHeader,
  ReportSkeleton,
  SectionLabel,
  toKpiItem,
  useReportTheme,
} from './ReportKit';

export interface ReportContext {
  page: ReportPage;
  /** Rows of web page 1 — the web draws its charts from the page on screen. */
  firstPageRows: ReportRow[];
  filters: ReportFilterValues;
  openDetails: (row: ReportRow) => void;
}

interface Props {
  reportKey: StandardReportKey;
  defaults: ReportFilterValues;
  filterOptions: (page: ReportPage) => ReportFilterOptions;
  /** Charts / funnels shown between the KPIs and the list. */
  renderInsights?: (ctx: ReportContext) => React.ReactNode;
  renderRow: (row: ReportRow, ctx: ReportContext) => React.ReactElement;
  listTitle?: (ctx: ReportContext) => string;
  /** Agent matrix tabs hide the list on the Targets / Activity tabs. */
  showList?: (ctx: ReportContext) => boolean;
}

/**
 * Shared frame of the five standard reports: title + active period + filter icon, KPI cards, insights, then the
 * report rows as cards (25 per web page, infinite scroll), pull-to-refresh, skeleton / empty / error states.
 * Every number comes from the web ReportsController through the mobile API.
 */
export function StandardReportLayout({ reportKey, defaults, filterOptions, renderInsights, renderRow, listTitle, showList }: Props) {
  const { t } = useReportTheme();
  const { bottomSpacing } = useBottomNavSpacing();
  const state = useReportFilters(defaults);
  const { filters } = state;
  const report = useStandardReport(reportKey, filters);
  const { page, table, rows, firstPageRows } = report;
  const [detailRow, setDetailRow] = useState<ReportRow | null>(null);
  const [exporting, setExporting] = useState(false);

  const openDetails = useCallback((row: ReportRow) => setDetailRow(row), []);
  const ctx: ReportContext | null = useMemo(
    () => (page ? { page, firstPageRows, filters, openDetails } : null),
    [page, firstPageRows, filters, openDetails]
  );
  const listVisible = ctx ? (showList ? showList(ctx) : true) : false;
  const listRows = listVisible && !report.isError ? rows : [];

  const runExport = async () => {
    if (!page) return;
    setExporting(true);
    try {
      await ReportsService.exportReport(reportKey, filters, page.title);
    } finally {
      setExporting(false);
    }
  };

  const header = (
    <View style={{ gap: 14, marginBottom: 14 }}>
      {ctx ? (
        <>
          <KpiGrid items={ctx.page.kpis.map(toKpiItem)} />
          {renderInsights?.(ctx)}
          {listVisible && table ? (
            <SectionLabel text={listTitle ? listTitle(ctx) : table.title} />
          ) : null}
        </>
      ) : null}
    </View>
  );

  const empty = report.isLoading ? (
    <ReportSkeleton />
  ) : report.isError ? (
    <ErrorState message={reportErrorMessage(report.error)} onRetry={() => report.refetch()} />
  ) : listVisible ? (
    <EmptyState icon={REPORT_VISUALS[reportKey].icon} />
  ) : null;

  const columns = table?.columns ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ReportHeader
        title={REPORT_SHORT_NAMES[reportKey]}
        subtitle={periodLabel(filters)}
        filterCount={state.filterCount}
        onFilter={page ? state.openSheet : undefined}
        onExport={page?.canExport ? runExport : undefined}
        exporting={exporting}
      />

      <FlatList<ReportRow>
        data={listRows}
        keyExtractor={(row, index) => `${row.leadId ?? row.drilldownAgentId ?? row.cells[0] ?? 'r'}-${index}`}
        renderItem={({ item }) =>
          !ctx ? null : item.isSummary ? (
            <ListCard title={cell(item, 0)} subtitle={columns[1]} value={cell(item, 1)} onPress={() => openDetails(item)} />
          ) : (
            renderRow(item, ctx)
          )
        }
        ListHeaderComponent={report.isLoading || report.isError ? null : header}
        ListEmptyComponent={empty}
        ListFooterComponent={<LoadMoreFooter loading={report.isFetchingNextPage} />}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 2, paddingBottom: bottomSpacing + 24, flexGrow: 1 }}
        onEndReached={() => {
          if (listVisible && report.hasNextPage && !report.isFetchingNextPage) report.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={report.isRefetching && !report.isFetchingNextPage && !report.isPlaceholderData}
            onRefresh={() => report.refetch()}
            colors={[t.brand]}
            tintColor={t.brand}
          />
        }
        initialNumToRender={8}
        maxToRenderPerBatch={10}
        windowSize={9}
        removeClippedSubviews
      />

      {page ? (
        <ReportFilterSheet
          visible={state.sheetOpen}
          value={filters}
          defaults={defaults}
          options={filterOptions(page)}
          onClose={state.closeSheet}
          onApply={state.applySheet}
        />
      ) : null}

      <BottomSheet visible={!!detailRow} title={detailRow ? cell(detailRow, 0) : ''} onClose={() => setDetailRow(null)}>
        {detailRow ? (
          <DetailList
            items={columns.slice(1).map((label, i) => ({ label, value: detailRow.cells[i + 1] }))}
          />
        ) : null}
      </BottomSheet>
    </View>
  );
}

/** Standard filter options shared by the reports (web _Filters.cshtml). */
export const baseFilterOptions = (page: ReportPage): ReportFilterOptions => ({
  periods: page.filter.periods,
  agents: page.filter.agents,
  sources: page.filter.sources,
  search: true,
});
