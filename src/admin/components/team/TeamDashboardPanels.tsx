import React, { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Award, Building2, ChevronDown, ChevronUp, Footprints, Search, Users } from 'lucide-react-native';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../theme/adminTheme';
import { isoDate } from '../../../utils/dateRangePresets';
import {
  dashboardService,
  SiteVisitProjectStat,
  TeamDashboardCard,
  TeamMemberPerformanceItem,
} from '../../services/dashboardService';

// ── Period (web TeamDashboard.cshtml: Today / Yesterday / This week / This month / This year / All time) ──
export type TeamPeriod = 'today' | 'yesterday' | 'week' | 'month' | 'year' | 'all';

const PERIODS: { value: TeamPeriod; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'All time' },
];

function periodRange(p: TeamPeriod): { start?: string; end?: string } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (p) {
    case 'today':
      return { start: isoDate(today), end: isoDate(today) };
    case 'yesterday': {
      const y = new Date(today);
      y.setDate(today.getDate() - 1);
      return { start: isoDate(y), end: isoDate(y) };
    }
    case 'week': {
      // Week starts on Monday (web)
      const monday = new Date(today);
      monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
      return { start: isoDate(monday), end: isoDate(today) };
    }
    case 'month':
      return { start: isoDate(new Date(today.getFullYear(), today.getMonth(), 1)), end: isoDate(today) };
    case 'year':
      return { start: isoDate(new Date(today.getFullYear(), 0, 1)), end: isoDate(today) };
    default:
      return {};
  }
}

function useTeamPeriodQuery(card: TeamDashboardCard, period: TeamPeriod) {
  return useQuery({
    queryKey: ['dashboardTeamPeriod', card, period],
    queryFn: ({ signal }) => {
      const { start, end } = periodRange(period);
      return dashboardService.getTeamDashboardPeriod(card, start, end, signal);
    },
    staleTime: 2 * 60 * 1000,
  });
}

const n = (v?: number | null) => (typeof v === 'number' && isFinite(v) ? v : 0);

// ── Small building blocks ──
function useTokens() {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  return {
    isDark,
    cardBg: t.cardBg,
    border: t.border,
    text: t.textPrimary,
    sub: t.textSecondary,
    inputBg: t.inputBg,
    brand: t.brand,
  };
}

function PeriodChips({ value, onChange }: { value: TeamPeriod; onChange: (p: TeamPeriod) => void }) {
  const k = useTokens();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
      {PERIODS.map((p) => {
        const active = p.value === value;
        return (
          <TouchableOpacity
            key={p.value}
            onPress={() => onChange(p.value)}
            style={[
              styles.chip,
              { borderColor: active ? k.text : k.border, backgroundColor: active ? k.inputBg : 'transparent' },
            ]}
          >
            <Text style={{ fontSize: 11.5, color: active ? k.text : k.sub, fontWeight: active ? '700' : '500' }}>
              {p.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const k = useTokens();
  return (
    <View style={[styles.searchBox, { backgroundColor: k.inputBg, borderColor: k.border }]}>
      <Search size={14} color={k.sub} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={k.sub}
        style={{ flex: 1, fontSize: 13, color: k.text, padding: 0 }}
      />
    </View>
  );
}

function Panel({ icon, title, caption, children }: { icon: React.ReactNode; title: string; caption?: string; children: React.ReactNode }) {
  const k = useTokens();
  return (
    <View style={[styles.panel, { backgroundColor: k.cardBg, borderColor: k.border }]}>
      <View style={styles.panelHeader}>
        <View style={[styles.iconWrap, { backgroundColor: k.inputBg }]}>{icon}</View>
        <Text style={[styles.panelTitle, { color: k.text }]}>{title}</Text>
      </View>
      {caption ? <Text style={[styles.caption, { color: k.sub }]}>{caption}</Text> : null}
      {children}
    </View>
  );
}

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  const k = useTokens();
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <View style={[styles.barTrack, { backgroundColor: k.inputBg }]}>
      {value > 0 && <View style={{ width: `${pct}%`, height: '100%', borderRadius: 4, backgroundColor: color }} />}
    </View>
  );
}

function StateRow({ loading, error, empty }: { loading: boolean; error: boolean; empty: boolean }) {
  const k = useTokens();
  if (loading) return <ActivityIndicator style={{ marginVertical: 16 }} color={k.sub} />;
  if (error) return <Text style={[styles.empty, { color: k.sub }]}>Could not load this card. Pull to refresh.</Text>;
  if (empty) return <Text style={[styles.empty, { color: k.sub }]}>No data for this period.</Text>;
  return null;
}

const ASSIGNED = '#3b82f6';
const CONTACTED = '#f97316';
const VISITED = '#10b981';
const PENDING = '#f59e0b';

// ── 1. Team Performance (assigned vs contacted, per agent) ──
export function TeamPerformancePanel() {
  const k = useTokens();
  const [period, setPeriod] = useState<TeamPeriod>('today');
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const { data, isLoading, isError } = useTeamPeriodQuery('team-performance', period);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.teamPerformance ?? [])
      .filter((m) => !q || (m.username || '').toLowerCase().includes(q))
      .sort((a, b) => n(b.leadsCount) - n(a.leadsCount));
  }, [data, search]);
  const visible = showAll ? rows : rows.slice(0, 6);
  const max = Math.max(1, ...rows.map((r) => Math.max(n(r.leadsCount), n(r.leadsWithActivityCount))));

  return (
    <Panel
      icon={<Users size={16} color={k.sub} />}
      title="Team Performance"
      caption="Assigned leads (blue) vs leads with contact activity (orange)."
    >
      <PeriodChips value={period} onChange={setPeriod} />
      <SearchBox value={search} onChange={setSearch} placeholder="Search agent" />
      <StateRow loading={isLoading} error={isError} empty={!isLoading && !isError && rows.length === 0} />
      {visible.map((m) => (
        <View key={m.userId} style={[styles.row, { borderColor: k.border }]}>
          <View style={styles.rowHead}>
            <Text style={[styles.rowTitle, { color: k.text }]} numberOfLines={1}>{m.username}</Text>
            <Text style={[styles.rowMeta, { color: k.sub }]}>
              {n(m.bookingsCount)} bookings · {n(m.conversionRate).toFixed(1)}%
            </Text>
          </View>
          <View style={styles.barLine}>
            <Text style={[styles.barLabel, { color: k.sub }]}>Assigned {n(m.leadsCount)}</Text>
            <Bar value={n(m.leadsCount)} max={max} color={ASSIGNED} />
          </View>
          <View style={styles.barLine}>
            <Text style={[styles.barLabel, { color: k.sub }]}>Contacted {n(m.leadsWithActivityCount)}</Text>
            <Bar value={n(m.leadsWithActivityCount)} max={max} color={CONTACTED} />
          </View>
          <Text style={[styles.rowFoot, { color: k.sub }]}>
            Calls {n(m.callsMade)} · WhatsApp {n(m.whatsappSent)} · Site visits {n(m.siteVisits)} · Follow-ups pending{' '}
            {n(m.pendingFollowUps)}
            {n(m.overdueFollowUps) > 0 ? ` (${n(m.overdueFollowUps)} overdue)` : ''}
          </Text>
        </View>
      ))}
      {rows.length > 6 && <ToggleAll open={showAll} onPress={() => setShowAll((v) => !v)} count={rows.length} />}
    </Panel>
  );
}

function ToggleAll({ open, onPress, count }: { open: boolean; onPress: () => void; count: number }) {
  const k = useTokens();
  return (
    <TouchableOpacity onPress={onPress} style={styles.toggle}>
      <Text style={{ fontSize: 12, fontWeight: '700', color: k.text }}>{open ? 'Show less' : `View all (${count})`}</Text>
      {open ? <ChevronUp size={14} color={k.text} /> : <ChevronDown size={14} color={k.text} />}
    </TouchableOpacity>
  );
}

// ── 2. Top Performers (score + follow-ups, targets, lead performance) ──
export function TopPerformersPanel({ performers }: { performers: TeamMemberPerformanceItem[] }) {
  const k = useTokens();
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return performers.filter((m) => !q || (m.username || '').toLowerCase().includes(q));
  }, [performers, search]);
  const visible = showAll ? rows : rows.slice(0, 5);

  return (
    <Panel icon={<Award size={16} color={k.sub} />} title="Top Performers">
      <SearchBox value={search} onChange={setSearch} placeholder="Search agent" />
      {rows.length === 0 && <Text style={[styles.empty, { color: k.sub }]}>No performance activity logged yet</Text>}
      {visible.map((m, i) => {
        const open = openId === m.userId;
        return (
          <View key={m.userId} style={[styles.row, { borderColor: k.border }]}>
            <TouchableOpacity onPress={() => setOpenId(open ? null : m.userId)} style={styles.rowHead}>
              <Text style={[styles.rowTitle, { color: k.text }]} numberOfLines={1}>
                {i + 1}. {m.username}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[styles.rowMeta, { color: k.text, fontWeight: '700' }]}>
                  Score {Math.round(n(m.performanceScore))}
                </Text>
                {open ? <ChevronUp size={14} color={k.sub} /> : <ChevronDown size={14} color={k.sub} />}
              </View>
            </TouchableOpacity>
            <Text style={[styles.rowFoot, { color: k.sub }]}>
              {n(m.leadsCount)} leads · {n(m.bookingsCount)} bookings · {n(m.conversionRate).toFixed(1)}% conversion
            </Text>
            {open && (
              <View style={{ marginTop: 8, gap: 8 }}>
                <Detail title="Follow-up status" items={[
                  ['Completed', n(m.followupsCompleted)],
                  ['Pending', n(m.pendingFollowUps)],
                  ['Overdue', n(m.overdueFollowUps)],
                ]} />
                <Detail title="Targets" items={
                  m.hasBookingTarget
                    ? [
                        [`Booking target (${m.bookingTargetPeriod || 'period'})`, n(m.bookingTarget)],
                        ['Bookings done', n(m.targetBookingsDone)],
                        ['Progress', `${Math.round(n(m.bookingTargetProgress))}%`],
                      ]
                    : [['Booking target', 'Not set']]
                } />
                <Detail title="Lead performance" items={[
                  ['New leads', n(m.newLeadsCount)],
                  ['Contacted', n(m.contactedLeadsCount)],
                  ['Dropped', n(m.droppedLeadsCount)],
                  ['Added today / yesterday', `${n(m.leadsAddedToday)} / ${n(m.leadsAddedYesterday)}`],
                  ['Calls (no answer)', `${n(m.callsMade)} (${n(m.noAnswerCalls)})`],
                  ['Visits this month', n(m.completedVisitsThisMonth)],
                  ['Notes / stage updates this month', `${n(m.notesThisMonth)} / ${n(m.stageUpdatesThisMonth)}`],
                  ['Active days this month', `${n(m.activeDaysThisMonth)} of ${n(m.elapsedMonthDays)}`],
                ]} />
              </View>
            )}
          </View>
        );
      })}
      {rows.length > 5 && <ToggleAll open={showAll} onPress={() => setShowAll((v) => !v)} count={rows.length} />}
    </Panel>
  );
}

function Detail({ title, items }: { title: string; items: [string, string | number][] }) {
  const k = useTokens();
  return (
    <View style={[styles.detail, { backgroundColor: k.inputBg }]}>
      <Text style={{ fontSize: 11, fontWeight: '700', color: k.sub, marginBottom: 4, textTransform: 'uppercase' }}>{title}</Text>
      {items.map(([label, value]) => (
        <View key={label} style={styles.detailRow}>
          <Text style={{ fontSize: 12, color: k.sub, flex: 1 }}>{label}</Text>
          <Text style={{ fontSize: 12, color: k.text, fontWeight: '600' }}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

// ── 3. Site Visits by Agent ──
export function AgentVisitsPanel() {
  const k = useTokens();
  const [period, setPeriod] = useState<TeamPeriod>('today');
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const { data, isLoading, isError } = useTeamPeriodQuery('agent-visits', period);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.agents ?? [])
      .filter((a) => !q || (a.username || '').toLowerCase().includes(q))
      .sort((a, b) => n(b.siteVisits) - n(a.siteVisits));
  }, [data, search]);
  const visible = showAll ? rows : rows.slice(0, 8);
  const max = Math.max(1, ...rows.map((r) => n(r.siteVisits)));

  return (
    <Panel icon={<Footprints size={16} color={k.sub} />} title="Site Visits by Agent" caption="Completed site visits for assigned leads.">
      <PeriodChips value={period} onChange={setPeriod} />
      <SearchBox value={search} onChange={setSearch} placeholder="Search agent" />
      <StateRow loading={isLoading} error={isError} empty={!isLoading && !isError && rows.length === 0} />
      {visible.map((a) => (
        <View key={a.userId} style={styles.barLine}>
          <Text style={[styles.barLabelWide, { color: k.text }]} numberOfLines={1}>{a.username}</Text>
          <Bar value={n(a.siteVisits)} max={max} color={VISITED} />
          <Text style={[styles.barValue, { color: k.text }]}>{n(a.siteVisits)}</Text>
        </View>
      ))}
      {rows.length > 8 && <ToggleAll open={showAll} onPress={() => setShowAll((v) => !v)} count={rows.length} />}
    </Panel>
  );
}

// ── 4. Project Enquiries & Visit Status ──
type ProjectMetric = 'all' | 'enquiries' | 'visited' | 'pending';
const METRICS: { value: ProjectMetric; label: string }[] = [
  { value: 'all', label: 'All metrics' },
  { value: 'enquiries', label: 'Enquiries' },
  { value: 'visited', label: 'Visited' },
  { value: 'pending', label: 'Pending visits' },
];

export function ProjectVisitsPanel() {
  const k = useTokens();
  const [period, setPeriod] = useState<TeamPeriod>('today');
  const [metric, setMetric] = useState<ProjectMetric>('all');
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const { data, isLoading, isError } = useTeamPeriodQuery('project-visits', period);
  const rows: SiteVisitProjectStat[] = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.projects ?? []).filter((p) => !q || (p.projectName || '').toLowerCase().includes(q));
  }, [data, search]);
  const visible = showAll ? rows : rows.slice(0, 6);
  const max = Math.max(1, ...rows.map((r) => Math.max(n(r.enquiries), n(r.visited), n(r.pending))));
  const show = (m: ProjectMetric) => metric === 'all' || metric === m;

  return (
    <Panel icon={<Building2 size={16} color={k.sub} />} title="Project Enquiries & Visit Status">
      <PeriodChips value={period} onChange={setPeriod} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 8 }}>
        {METRICS.map((m) => {
          const active = m.value === metric;
          return (
            <TouchableOpacity
              key={m.value}
              onPress={() => setMetric(m.value)}
              style={[styles.chip, { borderColor: active ? k.text : k.border, backgroundColor: active ? k.inputBg : 'transparent' }]}
            >
              <Text style={{ fontSize: 11.5, color: active ? k.text : k.sub, fontWeight: active ? '700' : '500' }}>{m.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <SearchBox value={search} onChange={setSearch} placeholder="Search project" />
      <StateRow loading={isLoading} error={isError} empty={!isLoading && !isError && rows.length === 0} />
      {visible.map((p, i) => (
        <View key={`${p.projectId ?? 'none'}-${i}`} style={[styles.row, { borderColor: k.border }]}>
          <Text style={[styles.rowTitle, { color: k.text, marginBottom: 4 }]} numberOfLines={1}>{p.projectName}</Text>
          {show('enquiries') && (
            <View style={styles.barLine}>
              <Text style={[styles.barLabel, { color: k.sub }]}>Enquiries {n(p.enquiries)}</Text>
              <Bar value={n(p.enquiries)} max={max} color={ASSIGNED} />
            </View>
          )}
          {show('visited') && (
            <View style={styles.barLine}>
              <Text style={[styles.barLabel, { color: k.sub }]}>Visited {n(p.visited)}</Text>
              <Bar value={n(p.visited)} max={max} color={VISITED} />
            </View>
          )}
          {show('pending') && (
            <View style={styles.barLine}>
              <Text style={[styles.barLabel, { color: k.sub }]}>Pending {n(p.pending)}</Text>
              <Bar value={n(p.pending)} max={max} color={PENDING} />
            </View>
          )}
        </View>
      ))}
      {rows.length > 6 && <ToggleAll open={showAll} onPress={() => setShowAll((v) => !v)} count={rows.length} />}
    </Panel>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: 16, borderWidth: 1, padding: 16, marginBottom: 20 },
  panelHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  iconWrap: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  panelTitle: { fontSize: 14, fontWeight: '700', letterSpacing: -0.2, flex: 1 },
  caption: { fontSize: 11, marginBottom: 8, lineHeight: 15 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16, borderWidth: 1 },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 8, marginTop: 8, marginBottom: 4,
  },
  row: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowTitle: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
  rowMeta: { fontSize: 11 },
  rowFoot: { fontSize: 11, marginTop: 4, lineHeight: 15 },
  barLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  barLabel: { fontSize: 11, width: 92 },
  barLabelWide: { fontSize: 12, width: 110, fontWeight: '600' },
  barValue: { fontSize: 12, fontWeight: '700', width: 28, textAlign: 'right' },
  barTrack: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingTop: 10 },
  detail: { borderRadius: 10, padding: 10 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2, gap: 8 },
  empty: { fontSize: 12, textAlign: 'center', paddingVertical: 14 },
});
