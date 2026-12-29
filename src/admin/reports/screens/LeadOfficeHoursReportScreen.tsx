import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Building2, ChevronDown, ChevronUp, ExternalLink, Timer } from 'lucide-react-native';
import { apiClient } from '../../../api/apiClient';
import { API_ENDPOINTS } from '../../../api/endpoints';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { TONES, tint } from '../constants';
import {
  ApiEnvelope,
  LeadOfficeHoursReport,
  OfficeHoursFilter,
  OfficeHoursLead,
  ReportFilterValues,
} from '../models/ReportTypes';
import { useReportFilters } from '../hooks/useReportFilters';
import { reportErrorMessage, toReportParams } from '../services/ReportsService';
import { periodLabel } from '../utils/reportCalculations';
import { Option, ReportFilterSheet, SearchField } from '../components/ReportFilterSheet';
import {
  Badge,
  BottomSheet,
  EmptyState,
  ErrorState,
  KpiGrid,
  LoadMoreFooter,
  ReportHeader,
  ReportSkeleton,
  SectionCard,
  Segmented,
  useReportTheme,
} from '../components/ReportKit';
import { formatDisplayDate } from '../components/DatePickerModal';
import { rs } from '../components/reportStyles';

/** Web default period of Reports/LeadResponseOfficeHours is today. */
const DEFAULTS: ReportFilterValues = { period: 'today' };

/** Web timestamps are India local time without an offset: read the parts as written. */
const timeOf = (iso: string) => iso.slice(11, 16);
const stamp = (iso?: string | null) => (iso ? `${formatDisplayDate(iso.slice(0, 10))} ${timeOf(iso)}` : '—');

/** Web: Reports → "Lead response & Office-Hours" — when leads arrived vs office hours, and every step after. */
export function LeadOfficeHoursReportScreen() {
  const router = useRouter();
  const { t } = useReportTheme();
  const { bottomSpacing } = useBottomNavSpacing();
  const state = useReportFilters(DEFAULTS);
  const { filters } = state;
  const [officeHours, setOfficeHours] = useState<OfficeHoursFilter>('all');
  const [project, setProject] = useState<string | undefined>(undefined);
  const [openId, setOpenId] = useState<number | null>(null);

  const query = useInfiniteQuery({
    queryKey: ['reports', 'lead-office-hours', filters, officeHours, project ?? ''],
    queryFn: ({ pageParam, signal }) => {
      const params: Record<string, string | number> = { ...toReportParams(filters), page: pageParam };
      if (officeHours !== 'all') params.officeHours = officeHours;
      if (project) params.interestedProject = project;
      return apiClient.get<ApiEnvelope<LeadOfficeHoursReport>>(API_ENDPOINTS.REPORTS.LEAD_OFFICE_HOURS, params, { signal });
    },
    initialPageParam: 1,
    getNextPageParam: (last) => {
      const p = last.data?.pagination;
      return p && p.pageNumber < p.totalPages ? p.pageNumber + 1 : undefined;
    },
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });

  const first = query.data?.pages[0]?.data;

  const [projectSheetOpen, setProjectSheetOpen] = useState(false);
  const [projectSearch, setProjectSearch] = useState('');
  const matchingProjects = useMemo(() => {
    const all = first?.filter.interestedProjects ?? [];
    const q = projectSearch.trim().toLowerCase();
    return q ? all.filter((name) => name.toLowerCase().includes(q)) : all;
  }, [first, projectSearch]);
  const closeProjectSheet = () => {
    setProjectSheetOpen(false);
    setProjectSearch('');
  };
  const pickProject = (name?: string) => {
    setProject(name);
    closeProjectSheet();
  };
  const leads = useMemo(() => (query.data?.pages ?? []).flatMap((page) => page.data?.leads ?? []), [query.data]);

  const header = first ? (
    <View style={{ gap: 14, marginBottom: 14 }}>
      <SectionCard>
        <Text style={{ fontSize: 12, fontWeight: '700', color: t.textMuted }}>Office hours</Text>
        <Text style={{ fontSize: 15, fontWeight: '800', color: t.textPrimary, marginTop: 4 }}>
          {first.officeStartTime} – {first.officeEndTime}
        </Text>
        <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>{first.officeWorkingDays}</Text>
        {first.configurationNotice ? (
          <Text style={{ fontSize: 12, color: TONES.amber, marginTop: 8, lineHeight: 17 }}>{first.configurationNotice}</Text>
        ) : null}
      </SectionCard>

      <KpiGrid
        items={[
          { label: 'Total leads', value: String(first.totalLeads) },
          { label: 'Within office hours', value: String(first.withinOfficeHoursCount) },
          { label: 'Outside office hours', value: String(first.outsideOfficeHoursCount) },
          { label: 'Showing', value: String(first.filteredLeadCount) },
        ]}
      />

      <Segmented<OfficeHoursFilter>
        options={[
          { key: 'all', label: 'All' },
          { key: 'within', label: 'Within hours' },
          { key: 'outside', label: 'Outside hours' },
        ]}
        value={officeHours}
        onChange={setOfficeHours}
      />

      {first.filter.interestedProjects.length > 0 ? (
        <TouchableOpacity
          onPress={() => setProjectSheetOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Interested project: ${project ?? 'All projects'}`}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            height: 48,
            paddingHorizontal: 14,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: project ? t.brand : t.border,
            backgroundColor: t.cardBg,
          }}
        >
          <Building2 size={17} color={t.textMuted} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: t.textMuted }}>Interested project</Text>
            <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }} numberOfLines={1}>
              {project ?? 'All projects'}
            </Text>
          </View>
          <ChevronDown size={18} color={t.textMuted} />
        </TouchableOpacity>
      ) : null}
    </View>
  ) : null;

  const renderItem = ({ item }: { item: OfficeHoursLead }) => {
    const open = openId === item.leadId;
    const tone = item.createdWithinOfficeHours ? TONES.green : TONES.amber;
    return (
      <View style={[rs.card, { backgroundColor: t.cardBg, borderColor: t.border, marginBottom: 10 }]}>
        <TouchableOpacity onPress={() => setOpenId(open ? null : item.leadId)} activeOpacity={0.8}>
          <View style={[rs.rowBetween, { alignItems: 'flex-start' }]}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={{ fontSize: 14.5, fontWeight: '800', color: t.textPrimary }} numberOfLines={1}>
                {item.leadName || `Lead #${item.leadId}`}
              </Text>
              <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }} numberOfLines={1}>
                {[item.contact, item.owner].filter(Boolean).join(' · ') || '—'}
              </Text>
            </View>
            {open ? <ChevronUp size={18} color={t.textMuted} /> : <ChevronDown size={18} color={t.textMuted} />}
          </View>
          <View style={[rs.rowCenter, { gap: 6, marginTop: 8, flexWrap: 'wrap' }]}>
            <Badge text={item.createdWithinOfficeHours ? 'Within office hours' : 'Outside office hours'} color={tone} />
            {item.stage ? <Badge text={item.stage} color={TONES.purple} /> : null}
            {item.source ? <Badge text={item.source} color={TONES.blue} /> : null}
          </View>
          <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 8 }}>
            Created {stamp(item.createdOn)} · {item.activityCount} {item.activityCount === 1 ? 'activity' : 'activities'}
            {item.propertyName ? ` · ${item.propertyName}` : ''}
          </Text>
        </TouchableOpacity>

        {open ? (
          <View style={{ marginTop: 12 }}>
            {item.timeline.length === 0 ? (
              <Text style={{ fontSize: 12, color: t.textMuted }}>No activity recorded yet.</Text>
            ) : (
              item.timeline.map((step, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ alignItems: 'center', width: 12 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 4, backgroundColor: tint(TONES.blue, 0.9) }} />
                    {i < item.timeline.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: t.border, marginVertical: 2 }} /> : null}
                  </View>
                  <View style={{ flex: 1, paddingBottom: 12 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary }}>{step.activity}</Text>
                    <Text style={{ fontSize: 11.5, color: t.textSecondary, marginTop: 2 }}>
                      {[stamp(step.occurredOn), step.actor, step.elapsedFromPrevious ? `+${step.elapsedFromPrevious}` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                </View>
              ))
            )}
            <TouchableOpacity
              onPress={() => router.push(`/admin/leads/${item.leadId}` as any)}
              style={[rs.smallBtn, { backgroundColor: t.badgeBg, alignSelf: 'flex-start', marginTop: 4 }]}
            >
              <Text style={[rs.smallBtnText, { color: t.brand }]}>Open lead</Text>
              <ExternalLink size={13} color={t.brand} />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ReportHeader
        title="Lead response & Office-Hours"
        subtitle={periodLabel(filters)}
        filterCount={state.filterCount}
        onFilter={first ? state.openSheet : undefined}
      />
      <FlatList<OfficeHoursLead>
        data={query.isLoading || query.isError ? [] : leads}
        keyExtractor={(item) => String(item.leadId)}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={
          query.isLoading ? (
            <ReportSkeleton kpis={4} chart={false} />
          ) : query.isError ? (
            <ErrorState message={reportErrorMessage(query.error)} onRetry={() => query.refetch()} />
          ) : (
            <EmptyState icon={Timer} />
          )
        }
        ListFooterComponent={<LoadMoreFooter loading={query.isFetchingNextPage} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 2, paddingBottom: bottomSpacing + 24, flexGrow: 1 }}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isFetchingNextPage && !query.isPlaceholderData}
            onRefresh={() => query.refetch()}
            colors={[t.brand]}
            tintColor={t.brand}
          />
        }
      />
      {first ? (
        <ReportFilterSheet
          visible={state.sheetOpen}
          value={filters}
          defaults={DEFAULTS}
          options={{
            periods: first.filter.periods,
            agents: first.filter.agents,
            sources: first.filter.sources,
            search: true,
          }}
          onClose={state.closeSheet}
          onApply={state.applySheet}
        />
      ) : null}
      <BottomSheet
        visible={projectSheetOpen}
        title="Interested project"
        onClose={closeProjectSheet}
      >
        <SearchField value={projectSearch} onChange={setProjectSearch} placeholder="Search projects" />
        <View style={{ gap: 6 }}>
          {!projectSearch.trim() ? (
            <Option label="All projects" on={!project} onPress={() => pickProject(undefined)} />
          ) : null}
          {matchingProjects.map((name) => (
            <Option key={name} label={name} on={project === name} onPress={() => pickProject(name)} />
          ))}
          {matchingProjects.length === 0 ? (
            <Text style={{ textAlign: 'center', color: t.textMuted, fontSize: 13, paddingVertical: 20 }}>
              {`No projects match "${projectSearch.trim()}"`}
            </Text>
          ) : null}
        </View>
      </BottomSheet>
    </View>
  );
}
