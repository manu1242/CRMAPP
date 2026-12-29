import React, { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Building2, Inbox, UserPlus } from 'lucide-react-native';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { usePermissionStore } from '../../../authorization/store/permissionStore';
import { ANALYTICS_PERIODS, TONES, tint } from '../constants';
import { AnalyticsAgent, AnalyticsLead, AnalyticsPayload } from '../models/ReportTypes';
import { useAnalytics } from '../hooks/useReports';
import { useReportFilters } from '../hooks/useReportFilters';
import { reportErrorMessage } from '../services/ReportsService';
import {
  analyticsActivityKpis,
  analyticsAgentKpis,
  analyticsLeadKpis,
  analyticsPropertyKpis,
  formatCount,
  formatCr,
  InsightKpi,
  isQuotaDone,
  periodLabel,
  safePercentage,
} from '../utils/reportCalculations';
import { StackedBars } from '../components/ReportCharts';
import { ReportFilterSheet } from '../components/ReportFilterSheet';
import {
  Avatar,
  Badge,
  EmptyState,
  ErrorState,
  KpiGrid,
  KpiItem,
  ListCard,
  ProgressBar,
  ReportHeader,
  ReportSkeleton,
  SectionCard,
  SectionLabel,
  useReportTheme,
} from '../components/ReportKit';
import {
  ANALYTICS_DEFAULTS,
  analyticsParams,
  LeadLifecycleSheet,
  QuotaSheet,
  TargetProgressCards,
  themeColor,
  UnassignedPoolSheet,
} from '../components/AnalyticsParts';
import { rs } from '../components/reportStyles';

type SectionKey = 'agents' | 'properties' | 'activity' | 'leads' | 'targets' | 'my-targets';

const SECTION_LABELS: Record<SectionKey, string> = {
  agents: 'Team',
  properties: 'Projects',
  activity: 'Activity',
  leads: 'Leads',
  targets: 'Targets',
  'my-targets': 'My Targets',
};

/** Web activity feed filter buttons (Analytics.cshtml filterActivityFeed). */
const ACTIVITY_TYPES = ['ALL', 'Call', 'WhatsApp', 'Follow-up', 'Site Visit', 'Stage Change'];
const ROSTER = [
  { key: 'ALL', label: 'All' },
  { key: 'NEW', label: 'New' },
  { key: 'INACTIVE', label: 'Inactive' },
] as const;

const toItems = (kpis: InsightKpi[], colors: string[]): KpiItem[] =>
  kpis.map((k, i) => ({ label: k.label, value: k.value, note: k.caption, color: colors[i % colors.length] }));

/** Web: Reports → 360° Analytics (Admin) / My Targets (staff) — ReportsController.Analytics. */
export function AnalyticsReportScreen() {
  const router = useRouter();
  const { t } = useReportTheme();
  const { width } = useWindowDimensions();
  const { bottomSpacing } = useBottomNavSpacing();
  const canSeeLeadActivity = usePermissionStore((s) => s.canSeeRoute('/admin/reports/lead-activity'));
  const state = useReportFilters(ANALYTICS_DEFAULTS);
  const { filters } = state;
  const query = useAnalytics(filters);
  const data = query.data;
  const isAdmin = !!data?.summary.isTenantAdmin;

  // Web: Admin opens on "Agents", every other role on "Agent My Targets"; Admin Quota Control is admin-only.
  const sections: SectionKey[] = isAdmin
    ? ['agents', 'properties', 'activity', 'leads', 'targets']
    : ['my-targets', 'agents', 'properties', 'activity', 'leads'];
  const [index, setIndex] = useState(0);
  const pager = useRef<FlatList<SectionKey>>(null);
  const goTo = (i: number) => {
    setIndex(i);
    pager.current?.scrollToIndex({ index: i, animated: true });
  };
  const onMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width));

  const [poolOpen, setPoolOpen] = useState(false);
  const [quotaAgent, setQuotaAgent] = useState<AnalyticsAgent | null>(null);
  const [lead, setLead] = useState<AnalyticsLead | null>(null);

  const openAgent = (agent: AnalyticsAgent) =>
    router.push(`/admin/reports/analytics/agent/${agent.id}${analyticsParams(filters, 'filterAgentId')}` as any);

  const title = data ? (isAdmin ? '360° Analytics' : 'My Targets') : 'Analytics';

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ReportHeader title={title} subtitle={periodLabel(filters)} filterCount={state.filterCount} onFilter={data ? state.openSheet : undefined} />

      {query.isLoading ? (
        <View style={{ paddingHorizontal: 16 }}>
          <ReportSkeleton />
        </View>
      ) : query.isError || !data ? (
        <ErrorState message={reportErrorMessage(query.error)} onRetry={() => query.refetch()} />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[rs.chipRow, { paddingBottom: 10 }]} style={{ flexGrow: 0 }}>
            {sections.map((key, i) => {
              const on = i === index;
              return (
                <TouchableOpacity key={key} onPress={() => goTo(i)} style={[rs.chip, { backgroundColor: on ? t.brand : 'transparent', borderColor: on ? t.brand : t.border }]}>
                  <Text style={[rs.chipText, { color: on ? '#fff' : t.textSecondary }]}>{SECTION_LABELS[key]}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <FlatList
            ref={pager}
            data={sections}
            keyExtractor={(key) => key}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onMomentumEnd}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            initialNumToRender={2}
            windowSize={3}
            renderItem={({ item }) => (
              <View style={{ width }}>
                <SectionPage
                  section={item}
                  data={data}
                  bottomSpacing={bottomSpacing}
                  refreshing={query.isRefetching && !query.isPlaceholderData}
                  onRefresh={() => query.refetch()}
                  onOpenAgent={openAgent}
                  onOpenPool={() => setPoolOpen(true)}
                  onEditQuota={setQuotaAgent}
                  onOpenLead={setLead}
                />
              </View>
            )}
          />
          <UnassignedPoolSheet data={data} visible={poolOpen} onClose={() => setPoolOpen(false)} />
          <QuotaSheet agent={quotaAgent} visible={!!quotaAgent} onClose={() => setQuotaAgent(null)} />
          <LeadLifecycleSheet
            lead={lead}
            onClose={() => setLead(null)}
            onOpenTimeline={
              canSeeLeadActivity
                ? (id) => {
                    setLead(null);
                    router.push(`/admin/reports/lead-activity/${id}` as any);
                  }
                : undefined
            }
          />
        </>
      )}

      {data ? (
        <ReportFilterSheet
          visible={state.sheetOpen}
          value={filters}
          defaults={ANALYTICS_DEFAULTS}
          options={{
            periods: ANALYTICS_PERIODS,
            agents: isAdmin ? data.filters.agents : undefined,
            properties: data.filters.properties,
            sources: data.filters.sources,
            leadStatuses: data.filters.leadStatuses,
            search: true,
          }}
          onClose={state.closeSheet}
          onApply={state.applySheet}
        />
      ) : null}
    </View>
  );
}

/* ── One swipeable section ───────────────────────────────────────────────────────────────── */

interface PageProps {
  section: SectionKey;
  data: AnalyticsPayload;
  bottomSpacing: number;
  refreshing: boolean;
  onRefresh: () => void;
  onOpenAgent: (agent: AnalyticsAgent) => void;
  onOpenPool: () => void;
  onEditQuota: (agent: AnalyticsAgent) => void;
  onOpenLead: (lead: AnalyticsLead) => void;
}

function SectionPage(props: PageProps) {
  const { section, data, bottomSpacing, refreshing, onRefresh } = props;
  const { t } = useReportTheme();
  const [roster, setRoster] = useState<(typeof ROSTER)[number]['key']>('ALL');
  const [activityType, setActivityType] = useState('ALL');

  const page = useMemo(() => {
    switch (section) {
      case 'agents': {
        const agents = data.agents.filter(
          (a) => roster === 'ALL' || (roster === 'NEW' && a.isNew) || (roster === 'INACTIVE' && a.adminStatus === 'Inactive')
        );
        return { kpis: toItems(analyticsAgentKpis(data), [TONES.blue, TONES.green, TONES.purple, TONES.amber]), list: agents };
      }
      case 'properties':
        return { kpis: toItems(analyticsPropertyKpis(data), [TONES.blue, TONES.green, TONES.amber, TONES.purple]), list: data.properties };
      case 'activity':
        return {
          kpis: toItems(analyticsActivityKpis(data), [TONES.blue, TONES.green, TONES.amber, TONES.purple]),
          list: data.activity.filter((a) => activityType === 'ALL' || a.type === activityType),
        };
      case 'leads':
        return { kpis: toItems(analyticsLeadKpis(data), [TONES.blue, TONES.green, TONES.purple, TONES.amber]), list: data.leads };
      case 'targets':
        return { kpis: [], list: data.agents };
      default:
        return { kpis: [], list: [] };
    }
  }, [section, data, roster, activityType]);

  const header = (
    <View style={{ gap: 14, marginBottom: 14 }}>
      {section === 'my-targets' ? (
        data.agents[0] ? <TargetProgressCards agent={data.agents[0]} greet /> : <EmptyState title="No target data yet" body="" />
      ) : null}
      <KpiGrid items={page.kpis} />
      {section === 'agents' ? <AgentsInsights {...props} roster={roster} setRoster={setRoster} /> : null}
      {section === 'properties' && data.properties.length ? <PropertiesChart data={data} /> : null}
      {section === 'activity' ? <AttendanceCard data={data} /> : null}
      {section === 'activity' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {ACTIVITY_TYPES.map((type) => {
            const on = type === activityType;
            return (
              <TouchableOpacity key={type} onPress={() => setActivityType(type)} style={[rs.chip, { backgroundColor: on ? t.textPrimary : t.cardBg, borderColor: on ? t.textPrimary : t.border }]}>
                <Text style={[rs.chipText, { color: on ? t.primaryBg : t.textSecondary }]}>{type === 'ALL' ? 'All' : type}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : null}
      {section === 'leads' ? <SectionLabel text={`Leads · ${formatCount(data.leads.length)}`} /> : null}
      {section === 'targets' ? <SectionLabel text="Quota by agent" /> : null}
    </View>
  );

  return (
    <FlatList<any>
      data={page.list}
      keyExtractor={(item, i) => `${section}-${item.id ?? item.name ?? i}-${i}`}
      renderItem={({ item }) => <SectionRow {...props} item={item} />}
      ListHeaderComponent={header}
      ListEmptyComponent={section === 'my-targets' ? null : <EmptyState icon={section === 'properties' ? Building2 : Inbox} />}
      ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottomSpacing + 24, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[t.brand]} tintColor={t.brand} />}
      initialNumToRender={8}
      windowSize={7}
      removeClippedSubviews
    />
  );
}

function SectionRow({ section, item, onOpenAgent, onEditQuota, onOpenLead }: PageProps & { item: any }) {
  const { t } = useReportTheme();
  if (section === 'agents') {
    const a = item as AnalyticsAgent;
    return (
      <ListCard
        leading={<Avatar label={a.initials || '?'} color={themeColor(a.performanceTheme)} />}
        title={a.name}
        subtitle={`${a.role} · ${a.activeDaysMonth}/${a.totalDaysMonth} days`}
        badge={
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Badge text={a.performanceLabel} color={themeColor(a.performanceTheme)} />
            {a.isNew ? <Badge text="New" color={TONES.blue} /> : null}
            {a.adminStatus === 'Inactive' ? <Badge text="Inactive" color={TONES.red} /> : null}
          </View>
        }
        value={`${a.performanceScore}%`}
        valueSub={`${a.assignedLeads} leads`}
        onPress={() => onOpenAgent(a)}
      />
    );
  }
  if (section === 'properties') {
    const p = item as AnalyticsPayload['properties'][number];
    return (
      <ListCard
        leading={<Avatar label={(p.name[0] ?? '?').toUpperCase()} color={TONES.teal} />}
        title={p.name}
        subtitle={`${p.bookings} booked · ${p.siteVisits} visits · ${p.pending} pending`}
        value={formatCount(p.enquiries)}
        valueSub={formatCr(p.achievedCr)}
      />
    );
  }
  if (section === 'activity') {
    const a = item as AnalyticsPayload['activity'][number];
    return (
      <ListCard
        title={`${a.agent} → ${a.lead}`}
        subtitle={a.detail}
        badge={<Badge text={a.type} color={TONES.amber} />}
        value={a.time.split(',')[1]?.trim() ?? ''}
        valueSub={a.time.split(',')[0]}
      />
    );
  }
  if (section === 'leads') {
    const l = item as AnalyticsLead;
    const color = themeColor(l.interestTheme);
    return (
      <ListCard
        title={l.name}
        subtitle={`${l.property} · ${l.source}`}
        badge={<Badge text={l.stage} color={color} />}
        value={l.dayTag}
        valueSub={l.siteVisitsCount ? `${l.siteVisitsCount} visits` : undefined}
        valueColor={l.dayTag === 'Overdue' ? TONES.red : undefined}
        onPress={() => onOpenLead(l)}
      />
    );
  }
  // targets — web Admin Quota Control ledger
  const a = item as AnalyticsAgent;
  const done = isQuotaDone(a);
  return (
    <View style={[rs.card, { backgroundColor: t.cardBg, borderColor: t.border, gap: 10 }]}>
      <View style={rs.rowBetween}>
        <View style={[rs.rowCenter, { gap: 10, flex: 1 }]}>
          <Avatar label={a.initials || '?'} color={themeColor(a.performanceTheme)} />
          <View style={{ flex: 1 }}>
            <Text style={[rs.listTitle, { color: t.textPrimary }]} numberOfLines={1}>
              {a.name}
            </Text>
            <Text style={[rs.listSub, { color: t.textSecondary }]}>{`${a.bookingsDone}/${a.bookingTarget} bookings · ${formatCr(a.revenueAchievedCr)} / ${formatCr(a.revenueTargetCr)}`}</Text>
          </View>
        </View>
        {done ? <Badge text="Achieved" color={TONES.green} /> : null}
      </View>
      <ProgressBar pct={safePercentage(a.bookingsDone, a.bookingTarget)} color={TONES.green} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TouchableOpacity onPress={() => onEditQuota(a)} style={[rs.smallBtn, { flex: 1, backgroundColor: t.badgeBg }]}>
          <Text style={[rs.smallBtnText, { color: t.brand }]}>Edit quota</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => onOpenAgent(a)} style={[rs.smallBtn, { flex: 1, backgroundColor: t.inputBg }]}>
          <Text style={[rs.smallBtnText, { color: t.textPrimary }]}>Agent view</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/* ── Section insights ────────────────────────────────────────────────────────────────────── */

function AgentsInsights({
  data,
  onOpenPool,
  roster,
  setRoster,
}: PageProps & { roster: string; setRoster: (v: any) => void }) {
  const { t } = useReportTheme();
  const top = [...data.agents].sort((a, b) => b.performanceScore - a.performanceScore).slice(0, 6);
  const counts: Record<string, number> = {
    ALL: data.agents.length,
    NEW: data.agents.filter((a) => a.isNew).length,
    INACTIVE: data.agents.filter((a) => a.adminStatus === 'Inactive').length,
  };
  return (
    <>
      {top.length ? (
        <SectionCard title="Conversion by agent">
          <StackedBars
            legend={[{ label: 'Conversion %', color: TONES.green }]}
            rows={top.map((a) => ({
              key: a.id,
              label: a.name,
              total: `${a.performanceScore}%`,
              segments: [{ label: 'Conversion', width: a.performanceScore, color: themeColor(a.performanceTheme), display: `${a.leadsClosed}/${a.assignedLeads} leads` }],
            }))}
          />
        </SectionCard>
      ) : null}
      {data.summary.isTenantAdmin ? (
        <TouchableOpacity onPress={onOpenPool} style={[rs.listCard, { backgroundColor: tint(TONES.amber, 0.12), borderColor: 'transparent' }]}>
          <View style={[rs.avatar, { backgroundColor: tint(TONES.amber, 0.2) }]}>
            <UserPlus size={18} color={TONES.amber} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[rs.listTitle, { color: t.textPrimary }]}>Unassigned leads</Text>
            <Text style={[rs.listSub, { color: t.textSecondary }]}>Tap to assign</Text>
          </View>
          <Text style={[rs.listValue, { color: TONES.amber }]}>{data.summary.unassignedLeadCount ?? data.unassigned.length}</Text>
        </TouchableOpacity>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {ROSTER.map((r) => {
          const on = r.key === roster;
          return (
            <TouchableOpacity key={r.key} onPress={() => setRoster(r.key)} style={[rs.chip, { backgroundColor: on ? t.textPrimary : t.cardBg, borderColor: on ? t.textPrimary : t.border }]}>
              <Text style={[rs.chipText, { color: on ? t.primaryBg : t.textSecondary }]}>{`${r.label} ${counts[r.key]}`}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </>
  );
}

function PropertiesChart({ data }: { data: AnalyticsPayload }) {
  const max = Math.max(0, ...data.properties.map((p) => p.enquiries));
  const w = (v: number) => (max === 0 ? 0 : (v * 100) / max);
  return (
    <SectionCard title="Enquiries by project">
      <StackedBars
        legend={[
          { label: 'Booked', color: TONES.green },
          { label: 'Pending', color: TONES.amber },
        ]}
        rows={[...data.properties]
          .sort((a, b) => b.enquiries - a.enquiries)
          .slice(0, 6)
          .map((p) => ({
            key: p.name,
            label: p.name,
            total: formatCount(p.enquiries),
            segments: [
              { label: 'Booked', width: w(p.bookings), color: TONES.green, display: formatCount(p.bookings) },
              { label: 'Pending', width: w(p.pending), color: TONES.amber, display: formatCount(p.pending) },
            ],
            caption: `${p.siteVisits} visits · ${formatCr(p.achievedCr)} collected`,
          }))}
      />
    </SectionCard>
  );
}

/** Web "Monthly Attendance" list: active days / elapsed days bar per agent. */
function AttendanceCard({ data }: { data: AnalyticsPayload }) {
  const { t } = useReportTheme();
  if (!data.agents.length) return null;
  return (
    <SectionCard title="Attendance this month">
      <View style={{ gap: 12 }}>
        {data.agents.map((a) => (
          <View key={a.id} style={{ gap: 6 }}>
            <View style={rs.rowBetween}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary, flex: 1 }} numberOfLines={1}>
                {a.name}
              </Text>
              <Text style={{ fontSize: 12, fontWeight: '700', color: a.adminStatus === 'Inactive' ? TONES.red : TONES.green }}>
                {a.adminStatus === 'Inactive' ? 'Inactive' : `${a.activeDaysMonth}/${a.totalDaysMonth} days`}
              </Text>
            </View>
            <ProgressBar pct={safePercentage(a.activeDaysMonth, a.totalDaysMonth)} color={a.adminStatus === 'Inactive' ? TONES.red : TONES.green} height={6} />
          </View>
        ))}
      </View>
    </SectionCard>
  );
}
