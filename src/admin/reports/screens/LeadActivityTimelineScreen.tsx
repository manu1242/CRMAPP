import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Activity,
  CalendarDays,
  ExternalLink,
  FileText,
  IndianRupee,
  MapPin,
  Phone,
  Sparkles,
  UserPlus,
} from 'lucide-react-native';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { DEFAULT_TIMELINE_PERIOD, TONES, tint } from '../constants';
import { LeadActivityDocument, LeadActivityEvent, ReportFilterValues } from '../models/ReportTypes';
import { useLeadTimeline } from '../hooks/useReports';
import { useReportFilters } from '../hooks/useReportFilters';
import { ReportsService, reportErrorMessage } from '../services/ReportsService';
import { addDaysIso, indianizeMoneyText, istTodayIso, periodLabel } from '../utils/reportCalculations';
import { ReportFilterSheet } from '../components/ReportFilterSheet';
import {
  Badge,
  EmptyState,
  ErrorState,
  KpiGrid,
  LoadMoreFooter,
  ReportHeader,
  ReportSkeleton,
  SectionCard,
  Segmented,
  toKpiItem,
  useReportTheme,
} from '../components/ReportKit';
import { formatDisplayDate } from '../components/DatePickerModal';
import { rs } from '../components/reportStyles';

type Tab = 'events' | 'documents';
const DEFAULTS: ReportFilterValues = { period: DEFAULT_TIMELINE_PERIOD };

/** Event category (web LeadActivityEventViewModel.Category) → icon + colour. */
const CATEGORY: Record<string, { icon: any; color: string }> = {
  Lead: { icon: Sparkles, color: TONES.blue },
  Assignment: { icon: UserPlus, color: TONES.purple },
  Contact: { icon: Phone, color: TONES.teal },
  'Follow-up': { icon: CalendarDays, color: TONES.amber },
  Visit: { icon: MapPin, color: TONES.pink },
  Document: { icon: FileText, color: TONES.slate },
  Booking: { icon: IndianRupee, color: TONES.green },
};
const categoryOf = (name: string) => CATEGORY[name] ?? { icon: Activity, color: TONES.blue };

/** Web timestamps are India local time without an offset: read the parts as written. */
const dayKey = (iso: string) => iso.slice(0, 10);
const timeOf = (iso: string) => iso.slice(11, 16);
const dayLabel = (key: string) => {
  const today = istTodayIso();
  if (key === today) return 'Today';
  if (key === addDaysIso(today, -1)) return 'Yesterday';
  return formatDisplayDate(key);
};

type FeedItem =
  | { kind: 'day'; key: string; label: string }
  | { kind: 'event'; key: string; event: LeadActivityEvent; last: boolean }
  | { kind: 'doc'; key: string; doc: LeadActivityDocument };

/** Web: GET /Reports/LeadActivity?leadId=… — journey timeline, snapshot, next action and documents. */
export function LeadActivityTimelineScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const leadId = Number(Array.isArray(params.leadId) ? params.leadId[0] : params.leadId) || 0;
  const { t, isDark } = useReportTheme();
  const { bottomSpacing } = useBottomNavSpacing();
  const [tab, setTab] = useState<Tab>('events');
  const [exporting, setExporting] = useState(false);
  const state = useReportFilters(DEFAULTS);
  const { filters } = state;

  const timeline = useLeadTimeline(leadId, tab, filters);
  const detail = timeline.detail;

  const feed: FeedItem[] = useMemo(() => {
    if (tab === 'documents') return timeline.documents.map((doc, i) => ({ kind: 'doc', key: `d${i}`, doc }));
    const items: FeedItem[] = [];
    let current = '';
    timeline.events.forEach((event, i) => {
      const key = dayKey(event.occurredOn);
      if (key !== current) {
        current = key;
        items.push({ kind: 'day', key: `h${key}`, label: dayLabel(key) });
      }
      const next = timeline.events[i + 1];
      items.push({ kind: 'event', key: `e${i}`, event, last: !next || dayKey(next.occurredOn) !== key });
    });
    return items;
  }, [tab, timeline.events, timeline.documents]);

  const runExport = async () => {
    setExporting(true);
    try {
      await ReportsService.exportLeadTimeline(leadId, filters);
    } finally {
      setExporting(false);
    }
  };

  const typeChips = detail ? ['All', ...detail.eventTypes] : [];

  const header = detail ? (
    <View style={{ gap: 14, marginBottom: 14 }}>
      {/* Snapshot */}
      <SectionCard>
        <View style={[rs.rowBetween, { alignItems: 'flex-start' }]}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: t.textMuted }}>{`Lead #${detail.leadId}`}</Text>
            <View style={[rs.rowCenter, { gap: 6, marginTop: 8, flexWrap: 'wrap' }]}>
              {detail.stage ? <Badge text={detail.stage} color={TONES.purple} /> : null}
              {detail.status ? <Badge text={detail.status} color={TONES.blue} /> : null}
              {detail.ageToBooking !== 'Not booked' ? <Badge text={`Booked in ${detail.ageToBooking}`} color={TONES.green} /> : null}
            </View>
          </View>
          <TouchableOpacity onPress={() => router.push(`/admin/leads/${detail.leadId}` as any)} style={[rs.smallBtn, { backgroundColor: t.badgeBg }]}>
            <Text style={[rs.smallBtnText, { color: t.brand }]}>Open lead</Text>
            <ExternalLink size={13} color={t.brand} />
          </TouchableOpacity>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 14, rowGap: 12 }}>
          {[
            ['Source', [detail.source, detail.campaign].filter(Boolean).join(' · ')],
            ['Agent', detail.agentName],
            ['Location', detail.preferredLocation],
            ['Requirement', [detail.bhk, detail.requirement, detail.propertyType].filter(Boolean).join(' · ')],
            ['Created', `${formatDisplayDate(detail.createdOn)} ${timeOf(detail.createdOn)}`],
          ].map(([label, value]) => (
            <View key={label as string} style={{ width: '50%', paddingRight: 8 }}>
              <Text style={{ fontSize: 11, fontWeight: '600', color: t.textMuted }}>{label}</Text>
              <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary, marginTop: 2 }} numberOfLines={2}>
                {value || '—'}
              </Text>
            </View>
          ))}
        </View>
      </SectionCard>

      <KpiGrid items={detail.kpis.map(toKpiItem)} />

      {/* Next action */}
      <View style={[rs.card, { backgroundColor: tint(TONES.amber, isDark ? 0.16 : 0.1), borderColor: 'transparent' }]}>
        <Text style={{ fontSize: 12, fontWeight: '800', color: TONES.amber }}>Next action</Text>
        <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary, marginTop: 6 }}>
          {detail.nextAction || 'No open follow-up'}
        </Text>
        {detail.nextActionDue || detail.nextActionOwner ? (
          <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 4 }}>
            {[detail.nextActionOwner, detail.nextActionDue].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
      </View>

      <Segmented
        options={[
          { key: 'events', label: `Timeline ${detail.eventsPagination.totalRows}` },
          { key: 'documents', label: `Documents ${detail.documentsPagination.totalRows}` },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'events' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {typeChips.map((type) => {
            const on = type === 'All' ? !filters.eventType : filters.eventType === type;
            const color = type === 'All' ? t.textPrimary : categoryOf(type).color;
            return (
              <TouchableOpacity
                key={type}
                onPress={() => state.setFilters((f) => ({ ...f, eventType: type === 'All' ? undefined : type }))}
                style={[rs.chip, { backgroundColor: on ? tint(color, 0.16) : t.cardBg, borderColor: on ? color : t.border }]}
              >
                <Text style={[rs.chipText, { color: on ? color : t.textSecondary }]}>{type}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  ) : null;

  const renderItem = ({ item }: { item: FeedItem }) => {
    if (item.kind === 'day') {
      return <Text style={{ fontSize: 12, fontWeight: '800', color: t.textMuted, marginTop: 8, marginBottom: 6 }}>{item.label.toUpperCase()}</Text>;
    }
    if (item.kind === 'doc') {
      return (
        <View style={[rs.listCard, { backgroundColor: t.cardBg, borderColor: t.border, marginBottom: 10 }]}>
          <View style={[rs.avatar, { backgroundColor: t.inputBg }]}>
            <FileText size={18} color={t.textSecondary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[rs.listTitle, { color: t.textPrimary }]} numberOfLines={2}>
              {item.doc.name}
            </Text>
            <Text style={[rs.listSub, { color: t.textSecondary }]}>
              {[item.doc.actor, `${formatDisplayDate(item.doc.occurredOn)} ${timeOf(item.doc.occurredOn)}`, item.doc.elapsed].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>
      );
    }
    const { icon: Icon, color } = categoryOf(item.event.category);
    return (
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ alignItems: 'center', width: 34 }}>
          <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: tint(color, 0.16), alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={16} color={color} />
          </View>
          {!item.last ? <View style={{ flex: 1, width: 2, backgroundColor: t.border, marginVertical: 4 }} /> : null}
        </View>
        <View style={{ flex: 1, paddingBottom: 16 }}>
          <View style={rs.rowBetween}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary, flex: 1, paddingRight: 8 }}>{item.event.event}</Text>
            <Text style={{ fontSize: 12, fontWeight: '600', color: t.textMuted }}>{timeOf(item.event.occurredOn)}</Text>
          </View>
          <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>
            {[item.event.actor, item.event.elapsed].filter(Boolean).join(' · ')}
          </Text>
          {item.event.details ? (
            <Text style={{ fontSize: 12.5, color: t.textPrimary, marginTop: 6, lineHeight: 18 }}>{indianizeMoneyText(item.event.details)}</Text>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ReportHeader
        title={detail?.leadName ?? 'Lead activity'}
        subtitle={periodLabel(filters)}
        filterCount={state.filterCount}
        onFilter={detail ? state.openSheet : undefined}
        onExport={detail?.canExport ? runExport : undefined}
        exporting={exporting}
      />
      <FlatList<FeedItem>
        data={timeline.isLoading || timeline.isError ? [] : feed}
        keyExtractor={(item) => item.key}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={
          timeline.isLoading ? (
            <ReportSkeleton kpis={4} chart={false} />
          ) : timeline.isError ? (
            <ErrorState message={reportErrorMessage(timeline.error)} onRetry={() => timeline.refetch()} />
          ) : (
            <EmptyState icon={tab === 'events' ? Activity : FileText} title={tab === 'events' ? 'No activity for this period' : 'No documents'} />
          )
        }
        ListFooterComponent={<LoadMoreFooter loading={timeline.isFetchingNextPage} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 2, paddingBottom: bottomSpacing + 24, flexGrow: 1 }}
        onEndReached={() => {
          if (timeline.hasNextPage && !timeline.isFetchingNextPage) timeline.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={timeline.isRefetching && !timeline.isFetchingNextPage && !timeline.isPlaceholderData}
            onRefresh={() => timeline.refetch()}
            colors={[t.brand]}
            tintColor={t.brand}
          />
        }
        initialNumToRender={12}
        windowSize={9}
      />
      {detail ? (
        <ReportFilterSheet
          visible={state.sheetOpen}
          value={filters}
          defaults={DEFAULTS}
          options={{
            periods: detail.filter.periods,
            agents: detail.filter.agents,
            eventTypes: detail.eventTypes,
            search: true,
            minDate: dayKey(detail.createdOn),
          }}
          onClose={state.closeSheet}
          onApply={state.applySheet}
        />
      ) : null}
    </View>
  );
}
