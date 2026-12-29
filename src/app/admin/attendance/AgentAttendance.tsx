import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, RefreshControl, StyleSheet, Image, Animated } from 'react-native';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import Svg, { Circle } from 'react-native-svg';
import { Users, ChevronRight, ShieldAlert, SearchX, Filter, FileSpreadsheet, FileText, Phone, CalendarDays, Lock } from 'lucide-react-native';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme, AdminThemeTokens } from '../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { useAuthStore } from '../../../auth/store/authStore';
import { attendanceService, AgentOverviewItem } from '../../../Services/attendanceService';
import { exportToExcel, exportToCSV } from '../../../Services/exportService';
import ScreenHeader from '../../../admin/components/ScreenHeader';
import FilterSheet from '../../../admin/components/FilterSheet';
import { DATE_PRESET_OPTIONS, DatePreset, presetToRange } from '../../../utils/dateRangePresets';

const PAGE_SIZE = 10;

// Cards show the agent type (Salary / Commission / Hybrid) as the role
const ROLES = [
  { label: 'All', value: '' },
  { label: 'Salary', value: 'Salary' },
  { label: 'Commission', value: 'Commission' },
  { label: 'Hybrid', value: 'Hybrid' },
];

// Web thresholds: Excellent ≥90, Good ≥75, Average ≥60, else Poor
const PERFORMANCE = [
  { label: 'All', value: '' },
  { label: 'Excellent (90%+)', value: 'excellent' },
  { label: 'Good (75–89%)', value: 'good' },
  { label: 'Average (60–74%)', value: 'average' },
  { label: 'Poor (<60%)', value: 'poor' },
];
// Small status dot only (the card itself stays neutral)
const PERF_DOT: Record<string, string> = { excellent: '#10b981', good: '#3b82f6', average: '#f59e0b', poor: '#ef4444' };

const initialsOf = (name?: string) =>
  (name || 'AG')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

const clampPct = (n?: number) => Math.min(100, Math.max(0, n || 0));
const fmtDate = (v?: string) => {
  if (!v) return '-';
  const d = new Date(v);
  return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

/* ── Progress ring ───────────────────────────────────────────────────── */

function Ring({ size, stroke, pct, color, track }: { size: number; stroke: number; pct: number; color: string; track: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={color}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${c} ${c}`}
        strokeDashoffset={c * (1 - pct / 100)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </Svg>
  );
}

/* ── Skeleton ────────────────────────────────────────────────────────── */

function SkeletonCard({ t }: { t: AdminThemeTokens }) {
  const [opacity] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  const block = (style: object) => <Animated.View style={[{ backgroundColor: t.inputBg, borderRadius: 8, opacity }, style]} />;
  return (
    <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <View style={styles.rowCenter}>
        {block({ width: 44, height: 44, borderRadius: 22 })}
        <View style={{ flex: 1, gap: 8, marginLeft: 12 }}>
          {block({ width: '55%', height: 13 })}
          {block({ width: '35%', height: 10 })}
        </View>
        {block({ width: 52, height: 52, borderRadius: 26 })}
      </View>
      {block({ width: '100%', height: 6, marginTop: 16 })}
    </View>
  );
}

/* ── Agent card (web: photo, name, role, email, phone, joined, attendance rate, present / absent / total, badge) ── */

const AgentCard = memo(function AgentCard({
  a,
  t,
  onOpen,
}: {
  a: AgentOverviewItem;
  t: AdminThemeTokens;
  onOpen: (a: AgentOverviewItem) => void;
}) {
  const rate = clampPct(a.attendancePercentage);
  const canOpen = a.canViewCalendar !== false;
  const presentShare = a.workingDays ? (a.presentDays / a.workingDays) * 100 : 0;

  return (
    <TouchableOpacity
      activeOpacity={canOpen ? 0.8 : 1}
      disabled={!canOpen}
      onPress={() => onOpen(a)}
      style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}
      accessibilityRole={canOpen ? 'button' : undefined}
      accessibilityLabel={`${a.username}, ${rate.toFixed(1)}% attendance, ${a.performance}${canOpen ? '. Open calendar' : ''}`}
    >
      <View style={styles.rowCenter}>
        <View style={[styles.avatar, { backgroundColor: t.inputBg }]}>
          {a.profileImage ? (
            <Image source={{ uri: a.profileImage }} style={styles.avatarImg} />
          ) : (
            <Text style={{ color: t.textPrimary, fontSize: 15, fontWeight: '800' }}>{initialsOf(a.username)}</Text>
          )}
        </View>

        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[styles.name, { color: t.textPrimary }]} numberOfLines={1}>
            {a.username}
          </Text>
          <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }} numberOfLines={1}>
            {[a.role || 'Agent', a.email].filter(Boolean).join(' · ')}
          </Text>
          <View style={[styles.pill, { backgroundColor: t.inputBg }]}>
            <View style={[styles.dot, { backgroundColor: PERF_DOT[(a.performanceKey || '').toLowerCase()] ?? PERF_DOT.poor }]} />
            <Text style={{ fontSize: 11, fontWeight: '700', color: t.textPrimary }}>{a.performance}</Text>
          </View>
        </View>

        <View style={styles.ringWrap}>
          <Ring size={56} stroke={5} pct={rate} color={t.textPrimary} track={t.inputBg} />
          <View style={StyleSheet.absoluteFill}>
            <View style={styles.ringCenter}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: t.textPrimary }}>{Math.round(rate)}%</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={[styles.metaRow, { borderTopColor: t.border }]}>
        <View style={[styles.rowCenter, { gap: 6, flex: 1 }]}>
          <Phone size={12} color={t.textMuted} />
          <Text style={{ fontSize: 12, color: t.textSecondary }} numberOfLines={1}>{a.phone || '-'}</Text>
        </View>
        <View style={[styles.rowCenter, { gap: 6, flex: 1 }]}>
          <CalendarDays size={12} color={t.textMuted} />
          <Text style={{ fontSize: 12, color: t.textSecondary }} numberOfLines={1}>Joined {fmtDate(a.joinDate)}</Text>
        </View>
      </View>

      {/* Present share of working days */}
      <View style={[styles.track, { backgroundColor: t.inputBg }]}>
        <View style={{ width: `${presentShare}%`, backgroundColor: t.textPrimary, borderRadius: 3 }} />
      </View>
      <View style={[styles.rowBetween, { marginTop: 8 }]}>
        <Text style={{ fontSize: 12, color: t.textSecondary }}>
          <Text style={{ fontWeight: '700', color: t.textPrimary }}>{a.presentDays}</Text> present ·{' '}
          <Text style={{ fontWeight: '700', color: t.textPrimary }}>{a.absentDays}</Text> absent ·{' '}
          <Text style={{ fontWeight: '700', color: t.textPrimary }}>{a.workingDays}</Text> days
        </Text>
        {canOpen ? <ChevronRight size={16} color={t.textMuted} /> : <Lock size={14} color={t.textMuted} />}
      </View>
    </TouchableOpacity>
  );
});

/* ── Screen ─────────────────────────────────────────────────────────── */

export default function AgentAttendance() {
  const router = useRouter();
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const user = useAuthStore((s) => s.user);

  const today = new Date();
  const currentYm = `${today.getFullYear()}-${today.getMonth() + 1}`;
  const [ym, setYm] = useState(currentYm);
  const [year, month] = ym.split('-').map(Number);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [perf, setPerf] = useState('');
  const [join, setJoin] = useState<DatePreset>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(id);
  }, [searchInput]);

  const params = useMemo(() => {
    const r = presetToRange(join);
    return {
      search: search || undefined,
      role: role || undefined,
      performance: perf || undefined,
      year,
      month,
      // Web From / To = agent join date
      fromDate: r.from,
      toDate: r.to,
      pageSize: PAGE_SIZE,
    };
  }, [search, role, perf, year, month, join]);

  const query = useInfiniteQuery({
    queryKey: ['agentAttendanceOverview', user?.userId, user?.tenantId, params],
    queryFn: ({ pageParam }) => attendanceService.getAgentOverview({ ...params, page: pageParam }).then((r) => r.data),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.pageNumber < last.totalPages ? last.pageNumber + 1 : undefined),
    enabled: !!user,
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });

  const first = query.data?.pages[0];
  const stats = first?.headerStats;
  const agents = useMemo(() => query.data?.pages.flatMap((p) => p.agents) ?? [], [query.data]);
  const totalCount = first?.totalCount ?? 0;
  const canExport = first?.canExport ?? false;

  const activeFilterCount = (ym !== currentYm ? 1 : 0) + (perf ? 1 : 0) + (role ? 1 : 0) + (join !== 'all' ? 1 : 0);
  const hasFilters = !!search || activeFilterCount > 0;

  // Web month picker: the last 12 months
  const monthOptions = useMemo(() => {
    const base = new Date();
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      return { value: `${d.getFullYear()}-${d.getMonth() + 1}`, label: d.toLocaleString('en-US', { month: 'short', year: 'numeric' }) };
    });
  }, []);
  const monthLabel = new Date(year, month - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });

  const resetFilters = () => {
    setYm(currentYm);
    setRole('');
    setPerf('');
    setJoin('all');
  };

  const openCalendar = useCallback(
    (a: AgentOverviewItem) => {
      if (a.canViewCalendar === false) return;
      router.push({
        pathname: '/admin/attendance/AgentCalender',
        params: { agentId: a.encodedAgentId || String(a.userId ?? a.agentId), month: String(month), year: String(year) },
      } as any);
    },
    [router, month, year]
  );

  // Web export: every agent matching the filters (not only the loaded pages), Excel or CSV
  const handleExport = async (kind: 'excel' | 'csv') => {
    if (exporting) return;
    setExporting(true);
    try {
      const res = await attendanceService.getAgentOverview({ ...params, page: 1, pageSize: 1000 });
      const rows = res.data?.agents ?? [];
      if (!rows.length) {
        Toast.show({ type: 'info', text1: 'No records', text2: 'No agent attendance to export.' });
        return;
      }
      const columns = [
        { header: 'Agent Name', key: 'username' },
        { header: 'Email', key: 'email' },
        { header: 'Phone', key: 'phone' },
        { header: 'Role', key: 'role' },
        { header: 'Join Date', key: 'joinDate', formatter: (v: any) => (v ? String(v).split('T')[0] : '') },
        { header: 'Present Days', key: 'presentDays' },
        { header: 'Absent Days', key: 'absentDays' },
        { header: 'Working Days', key: 'workingDays' },
        { header: 'Attendance %', key: 'attendancePercentage', formatter: (v: any) => `${Number(v || 0).toFixed(1)}%` },
        { header: 'Performance', key: 'performance' },
      ];
      const fileName = `Agent_Attendance_${year}_${String(month).padStart(2, '0')}`;
      if (kind === 'excel') await exportToExcel({ data: rows, fileName, sheetName: 'Agent Attendance', columns });
      else await exportToCSV({ data: rows, fileName, columns });
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Export failed', text2: e?.response?.data?.message || e?.message || 'Please try again.' });
    } finally {
      setExporting(false);
    }
  };

  // Web metric cards: Total Agents · Working Days · Avg Attendance · Month
  const Header = (
    <View style={{ gap: 12, marginBottom: 12 }}>
      <View style={styles.statsRow}>
        {[
          { label: 'AGENTS', value: String(stats?.totalAgents ?? 0) },
          { label: 'WORKING DAYS', value: String(stats?.workingDays ?? 0) },
          { label: 'AVG ATTEND.', value: `${clampPct(stats?.avgAttendancePercentage).toFixed(1)}%` },
          { label: 'MONTH', value: stats?.currentMonthShort || new Date(year, month - 1, 1).toLocaleString('en-US', { month: 'short' }) },
        ].map((s) => (
          <View key={s.label} style={[styles.stat, { backgroundColor: t.cardBg, borderColor: t.border }]}>
            <Text style={[styles.statValue, { color: t.textPrimary }]} numberOfLines={1}>{s.value}</Text>
            <Text style={[styles.statLabel, { color: t.textSecondary }]} numberOfLines={1}>{s.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.rowBetween}>
        <View style={[styles.rowCenter, { gap: 8 }]}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>
            {totalCount} {totalCount === 1 ? 'agent' : 'agents'}
          </Text>
          {(query.isFetching && !query.isRefetching && !query.isFetchingNextPage) || exporting ? (
            <ActivityIndicator size="small" color={t.textMuted} />
          ) : null}
        </View>
        {activeFilterCount > 0 ? (
          <TouchableOpacity onPress={resetFilters} hitSlop={8}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: t.textSecondary }}>Clear filters</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );

  const Empty = query.isLoading ? (
    <View style={{ gap: 10 }}>
      {[0, 1, 2, 3].map((i) => (
        <SkeletonCard key={i} t={t} />
      ))}
    </View>
  ) : query.isError ? (
    <View style={[styles.empty, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <View style={[styles.emptyIcon, { backgroundColor: t.inputBg }]}>
        <ShieldAlert size={26} color={t.textMuted} />
      </View>
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>Couldn’t load attendance</Text>
      <Text style={[styles.emptyBody, { color: t.textSecondary }]}>
        {(query.error as any)?.response?.data?.message || (query.error as any)?.message || 'Something went wrong.'}
      </Text>
      <TouchableOpacity onPress={() => query.refetch()} style={[styles.primaryBtn, { backgroundColor: t.brand }]}>
        <Text style={{ color: '#fff', fontWeight: '700' }}>Try again</Text>
      </TouchableOpacity>
    </View>
  ) : (
    <View style={[styles.empty, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <View style={[styles.emptyIcon, { backgroundColor: t.inputBg }]}>
        {hasFilters ? <SearchX size={26} color={t.textMuted} /> : <Users size={26} color={t.textMuted} />}
      </View>
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>{hasFilters ? 'No matching agents' : 'No approved agents'}</Text>
      <Text style={[styles.emptyBody, { color: t.textSecondary }]}>
        {hasFilters ? 'Try a different search or filter.' : 'Approved agents will appear here with their monthly attendance.'}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      {/* Shared list header: back · title · filter · search · ⋮ export */}
      <ScreenHeader
        title="Agent Attendance"
        subtitle={monthLabel}
        actions={[
          { key: 'filter', icon: Filter, label: 'Filters', onPress: () => setFilterOpen(true), active: activeFilterCount > 0, badge: activeFilterCount || undefined },
        ]}
        search={{ value: searchInput, onChangeText: setSearchInput, placeholder: 'Search name, email, phone...' }}
        menu={
          canExport
            ? [
                { key: 'excel', label: 'Export Excel (.xlsx)', icon: FileSpreadsheet, onPress: () => handleExport('excel') },
                { key: 'csv', label: 'Export CSV (.csv)', icon: FileText, onPress: () => handleExport('csv') },
              ]
            : []
        }
      />

      <FilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        canReset={activeFilterCount > 0}
        onReset={() => { resetFilters(); setFilterOpen(false); }}
        sections={[
          { key: 'month', title: 'Month', options: monthOptions, selected: ym, onSelect: setYm },
          { key: 'perf', title: 'Performance', options: PERFORMANCE, selected: perf, onSelect: setPerf },
          { key: 'role', title: 'Agent type', options: ROLES, selected: role, onSelect: setRole },
          { key: 'join', title: 'Joined', options: DATE_PRESET_OPTIONS, selected: join, onSelect: (v) => setJoin(v as DatePreset) },
        ]}
      />

      <FlatList
        data={query.isLoading || query.isError ? [] : agents}
        keyExtractor={(a) => String(a.agentId)}
        renderItem={({ item }) => <AgentCard a={item} t={t} onOpen={openCalendar} />}
        ListHeaderComponent={query.isError ? null : Header}
        ListEmptyComponent={Empty}
        ListFooterComponent={
          query.isFetchingNextPage ? (
            <View style={{ paddingVertical: 18 }}>
              <ActivityIndicator color={t.textMuted} />
            </View>
          ) : null
        }
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpacing + 20, flexGrow: 1 }}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => query.refetch()} colors={[t.brand]} tintColor={t.brand} />
        }
        keyboardShouldPersistTaps="handled"
        initialNumToRender={6}
        windowSize={7}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dot: { width: 6, height: 6, borderRadius: 3 },

  statsRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 2, borderRadius: 14, borderWidth: 1 },
  statValue: { fontSize: 16, fontWeight: '800' },
  statLabel: { fontSize: 9, fontWeight: '700', marginTop: 3, letterSpacing: 0.3 },

  card: { borderRadius: 16, borderWidth: 1, padding: 14 },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg: { width: 46, height: 46 },
  name: { fontSize: 15, fontWeight: '700' },
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginTop: 6 },
  ringWrap: { alignItems: 'center', justifyContent: 'center' },
  ringCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingTop: 10, borderTopWidth: 1 },
  track: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 12 },

  empty: { borderRadius: 16, borderWidth: 1, padding: 28, alignItems: 'center', gap: 8 },
  emptyIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginTop: 4 },
  emptyBody: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  primaryBtn: { paddingHorizontal: 22, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
});
