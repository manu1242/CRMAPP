import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { AlertCircle, CalendarDays, ChevronDown, ChevronUp, FileText, Filter, Users } from 'lucide-react-native';
import ScreenHeader from '../../../admin/components/ScreenHeader';
import FilterSheet from '../../../admin/components/FilterSheet';
import { DatePickerModal } from '../../../admin/reports/components/DatePickerModal';
import { useAuthStore } from '../../../auth/store/authStore';
import { useTheme } from '../../../contexts/ThemeContext';
import { AdminThemeTokens, getAdminTheme } from '../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { formatDateValue, formatTimeValue, nowInCrm } from '../../../utils/crmDateTime';
import { activityMonitorService, MonitorFilters, MonitorRow, MonitorTab } from '../../../Services/activityMonitorService';

const TABS: { value: MonitorTab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'leave', label: 'Leave' },
  { value: 'no-login', label: 'No CRM sign-in' },
  { value: 'attendance-missing', label: 'No check-in' },
  { value: 'sign-ins', label: 'CRM sign-ins' },
  { value: 'activity', label: 'Activity done' },
  { value: 'zero-activity', label: 'Zero activity' },
];

const GOOD = '#059669';
const BAD = '#dc2626';
const WARN = '#d97706';
const LEAVE_COLORS: Record<string, string | undefined> = { Approved: GOOD, Pending: WARN, Rejected: BAD, Cancelled: '#6366f1' };

const today = () => nowInCrm().date;
const defaults = (): MonitorFilters => ({ date: today(), team: '', role: '', leaveStatus: 'all', attendanceStatus: 'all', tab: 'all', search: '' });

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One labelled fact on a card. `tone` colours only the states that need attention (or are confirmed good). */
function Fact({ t, label, value, tone, note }: { t: AdminThemeTokens; label: string; value: string; tone?: string; note?: string | null }) {
  return (
    <View style={styles.fact}>
      <Text style={[styles.factLabel, { color: t.textSecondary }]}>{label}</Text>
      <Text style={[styles.factValue, { color: tone ?? t.textPrimary }]}>{value}</Text>
      {note ? <Text style={[styles.factNote, { color: t.textSecondary }]}>{note}</Text> : null}
    </View>
  );
}

function EmployeeCard({ row, t, team, date, signInsKept }: { row: MonitorRow; t: AdminThemeTokens; team?: string; date: string; signInsKept: boolean }) {
  const [open, setOpen] = useState(false);

  const attendance = row.attendanceCheckedIn
    ? { value: 'Checked in', tone: GOOD, note: formatTimeValue(row.attendanceCheckInTime) }
    : row.approvedLeaveToday && signInsKept
      ? { value: 'On leave' }
      : row.noAttendanceCheckInAfterGrace
        ? { value: 'Missing after grace', tone: BAD }
        : { value: 'Not checked in' };

  const signIn = !signInsKept
    ? { value: 'History not kept' }
    : row.crmSignInCountToday > 0
      ? { value: formatTimeValue(row.firstCrmSignInToday) || 'Signed in', tone: GOOD, note: count(row.crmSignInCountToday, 'sign-in') }
      : row.noCrmSignInAfterGrace
        ? { value: 'Missing after grace', tone: BAD }
        : { value: 'Not signed in' };

  const hasLeave = !!row.leaveStatus && row.leaveStatus !== 'None';
  const leaveDates = [formatDateValue(row.leaveFrom), formatDateValue(row.leaveTo)].filter(Boolean);
  const activity = row.activityDone
    ? { label: 'Activity done', color: GOOD }
    : row.activityExpected
      ? { label: 'No activity', color: BAD }
      : { label: 'Not expected', color: t.textSecondary };

  return (
    <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: t.textPrimary }]}>{row.name}</Text>
          <Text style={[styles.role, { color: t.textSecondary }]}>{[row.role, team].filter(Boolean).join(' · ')}</Text>
        </View>
        <Text style={[styles.activity, { color: activity.color }]}>{activity.label}</Text>
      </View>

      <View style={styles.facts}>
        <Fact t={t} label="Attendance" {...attendance} />
        <Fact t={t} label="CRM sign-in" {...signIn} />
        <Fact
          t={t}
          label="Leave"
          value={hasLeave ? `${row.leaveStatus}${row.leaveType ? ` · ${row.leaveType}` : ''}` : 'No request'}
          tone={hasLeave ? LEAVE_COLORS[row.leaveStatus] : undefined}
          note={
            [
              hasLeave && leaveDates.length ? (leaveDates[0] === leaveDates[1] ? leaveDates[0] : leaveDates.join(' to ')) : '',
              row.hasUpcomingLeave && row.upcomingLeave ? `Upcoming: ${row.upcomingLeave}` : '',
            ]
              .filter(Boolean)
              .join('\n') || null
          }
        />
        <Fact t={t} label="Leads assigned" value={String(row.leadsAssignedToday)} />
      </View>

      <TouchableOpacity
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={[styles.more, { borderTopColor: t.border }]}
      >
        <Text style={{ flex: 1, fontSize: 13, fontWeight: '600', color: t.textSecondary }}>{open ? 'Hide details' : 'Activity and leave history'}</Text>
        {open ? <ChevronUp size={16} color={t.textSecondary} /> : <ChevronDown size={16} color={t.textSecondary} />}
      </TouchableOpacity>

      {open && (
        <View style={{ gap: 6, paddingBottom: 14 }}>
          <Text style={[styles.detail, { color: t.textPrimary }]}>
            {formatDateValue(date)}: {count(row.leadsCreated, 'new lead')}, {count(row.leadActivities, 'lead update')},{' '}
            {count(row.completedFollowUps, 'completed follow-up')}, {count(row.whatsAppMessages, 'WhatsApp message')}.
          </Text>
          {row.leaveHistory?.length ? (
            row.leaveHistory.map((entry, i) => (
              <Text key={i} style={[styles.detail, { color: t.textSecondary }]}>
                {entry}
              </Text>
            ))
          ) : (
            <Text style={[styles.detail, { color: t.textSecondary }]}>No leave history.</Text>
          )}
        </View>
      )}
    </View>
  );
}

/** Web "Attendance & Activity Monitor": who checked in, signed in, is on leave and worked on leads on a day. */
export default function ActivityMonitorScreen() {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const user = useAuthStore((s) => s.user);

  const [filters, setFilters] = useState<MonitorFilters>(defaults);
  const patch = (next: Partial<MonitorFilters>) => setFilters((f) => ({ ...f, ...next }));
  const [searchInput, setSearchInput] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((f) => (f.search === searchInput.trim() ? f : { ...f, search: searchInput.trim() }));
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const query = useInfiniteQuery({
    queryKey: ['activityMonitor', user?.tenantId ?? 0, user?.userId ?? 0, filters],
    queryFn: async ({ pageParam, signal }) => {
      const res = await activityMonitorService.get(filters, pageParam, signal);
      if (!res?.success || !res.data) throw new Error(res?.message || 'The monitor could not be loaded.');
      return res.data;
    },
    initialPageParam: 1,
    getNextPageParam: (last) => (last.pageNumber < last.totalPages ? last.pageNumber + 1 : undefined),
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  });

  const data = query.data?.pages[0];
  // A refresh can move someone between pages: never list a person twice
  const rows = useMemo(() => {
    const seen = new Set<number>();
    return (query.data?.pages ?? []).flatMap((p) => p.rows).filter((r) => !seen.has(r.userId) && !!seen.add(r.userId));
  }, [query.data]);
  const teamNames = useMemo(() => new Map((data?.teams ?? []).map((team) => [team.id, team.name])), [data?.teams]);

  const activeCount =
    (filters.team ? 1 : 0) + (filters.role ? 1 : 0) + (filters.leaveStatus !== 'all' ? 1 : 0) + (filters.attendanceStatus !== 'all' ? 1 : 0);
  const isFiltered = activeCount > 0 || !!filters.search || filters.tab !== 'all';

  const resetFilters = () => patch({ team: '', role: '', leaveStatus: 'all', attendanceStatus: 'all' });
  const clearAll = () => {
    setSearchInput('');
    patch({ team: '', role: '', leaveStatus: 'all', attendanceStatus: 'all', tab: 'all', search: '' });
  };

  const runExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await activityMonitorService.exportCsv(filters);
    } finally {
      setExporting(false);
    }
  };

  const summary: { label: string; value?: number; tab: MonitorTab; alert?: boolean }[] = [
    { label: 'Employees', value: data?.teamSize, tab: 'all' },
    { label: 'On approved leave', value: data?.onApprovedLeaveTodayCount, tab: 'leave' },
    { label: 'Upcoming leave, next 7 days', value: data?.upcomingLeaveCount, tab: 'leave' },
    { label: 'No CRM sign-in', value: data?.noCrmSignInCount, tab: 'no-login', alert: true },
    { label: 'No attendance check-in', value: data?.noAttendanceCheckInCount, tab: 'attendance-missing', alert: true },
    { label: 'CRM sign-ins', value: data?.crmSignInCount, tab: 'sign-ins' },
  ];

  const errorText = (query.error as any)?.response?.data?.message || (query.error as Error | null)?.message;

  const header = (
    <View style={{ gap: 14, paddingBottom: 14 }}>
      <TouchableOpacity
        onPress={() => setDateOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Date: ${formatDateValue(filters.date)}. Change date`}
        style={[styles.date, { backgroundColor: t.cardBg, borderColor: t.border }]}
      >
        <CalendarDays size={18} color={t.textSecondary} />
        <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: t.textPrimary }}>
          {filters.date === today() ? `Today, ${formatDateValue(filters.date)}` : formatDateValue(filters.date)}
        </Text>
        <ChevronDown size={16} color={t.textSecondary} />
      </TouchableOpacity>

      <View style={[styles.summary, { backgroundColor: t.cardBg, borderColor: t.border }]}>
        {summary.map((item, i) => (
          <TouchableOpacity
            key={item.label}
            onPress={() => patch({ tab: item.tab })}
            accessibilityRole="button"
            accessibilityLabel={`${item.label}: ${item.value ?? 0}. Show these employees`}
            style={[styles.summaryCell, { borderColor: t.border }, i % 2 === 0 && { borderRightWidth: 1 }, i > 1 && { borderTopWidth: 1 }]}
          >
            <Text style={[styles.summaryValue, { color: item.alert && item.value ? BAD : t.textPrimary }]}>{item.value ?? '–'}</Text>
            <Text style={[styles.summaryLabel, { color: t.textSecondary }]}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {!!data?.gracePeriodLabel && (
        <Text style={{ fontSize: 12, lineHeight: 17, color: t.textSecondary }}>
          Missing sign-ins and check-ins count after a grace period of {data.gracePeriodLabel}. These totals cover everyone you can see, whatever the filters.
        </Text>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
        {TABS.map((tab) => {
          const on = filters.tab === tab.value;
          return (
            <TouchableOpacity
              key={tab.value}
              onPress={() => patch({ tab: tab.value })}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[styles.tab, { borderColor: on ? t.textPrimary : t.border, backgroundColor: on ? t.textPrimary : t.cardBg }]}
            >
              <Text style={{ fontSize: 13, fontWeight: '600', color: on ? t.primaryBg : t.textSecondary }}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  const empty = query.isLoading ? (
    <ActivityIndicator size="large" color={t.textSecondary} style={{ marginTop: 40 }} />
  ) : query.isError ? (
    <View style={styles.empty}>
      <AlertCircle size={28} color={BAD} />
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>Couldn’t load the monitor</Text>
      <Text style={[styles.emptyBody, { color: t.textSecondary }]}>{errorText}</Text>
      <TouchableOpacity onPress={() => query.refetch()} style={[styles.button, { backgroundColor: t.brand }]} accessibilityRole="button">
        <Text style={{ color: '#fff', fontWeight: '700' }}>Try again</Text>
      </TouchableOpacity>
    </View>
  ) : (
    <View style={styles.empty}>
      <Users size={28} color={t.textMuted} />
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>{isFiltered ? 'No one matches these filters' : 'No employees to show'}</Text>
      {isFiltered && (
        <TouchableOpacity onPress={clearAll} style={[styles.button, { borderWidth: 1, borderColor: t.border }]} accessibilityRole="button">
          <Text style={{ color: t.textPrimary, fontWeight: '700' }}>Clear filters</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ScreenHeader
        title="Activity Monitor"
        subtitle="Attendance, sign-ins and lead activity"
        actions={[{ key: 'filter', icon: Filter, label: 'Filters', onPress: () => setFilterOpen(true), active: activeCount > 0, badge: activeCount || undefined }]}
        search={{ value: searchInput, onChangeText: setSearchInput, placeholder: 'Search name or email' }}
        menu={[{ key: 'csv', label: exporting ? 'Exporting…' : 'Export CSV', icon: FileText, onPress: runExport }]}
      />

      <FlatList
        data={rows}
        keyExtractor={(row) => String(row.userId)}
        renderItem={({ item }) => (
          <EmployeeCard
            row={item}
            t={t}
            date={data?.date ?? filters.date}
            team={item.teamId ? teamNames.get(item.teamId) : undefined}
            signInsKept={data?.signInDataAvailableForSelectedDate ?? true}
          />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator color={t.textSecondary} style={{ marginVertical: 16 }} /> : null}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ padding: 16, paddingBottom: bottomSpacing + 16, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        onEndReached={() => query.hasNextPage && !query.isFetchingNextPage && query.fetchNextPage()}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage && !query.isPlaceholderData} onRefresh={() => query.refetch()} tintColor={t.textSecondary} />
        }
      />

      <FilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        canReset={activeCount > 0}
        onReset={() => {
          resetFilters();
          setFilterOpen(false);
        }}
        sections={[
          {
            key: 'attendance',
            title: 'Attendance',
            options: [
              { value: 'all', label: 'All' },
              { value: 'checked-in', label: 'Checked in' },
              { value: 'not-checked-in', label: 'Not checked in' },
            ],
            selected: filters.attendanceStatus,
            onSelect: (attendanceStatus) => patch({ attendanceStatus }),
          },
          {
            key: 'leave',
            title: 'Leave status',
            options: [{ value: 'all', label: 'All' }, ...(data?.leaveStatuses ?? []).map((s) => ({ value: s, label: s }))],
            selected: filters.leaveStatus,
            onSelect: (leaveStatus) => patch({ leaveStatus }),
          },
          {
            key: 'team',
            title: 'Team',
            options: [{ value: '', label: 'All teams' }, ...(data?.teams ?? []).map((team) => ({ value: String(team.id), label: team.name }))],
            selected: filters.team,
            onSelect: (team) => patch({ team }),
          },
          {
            key: 'role',
            title: 'Role',
            options: [{ value: '', label: 'All roles' }, ...(data?.roles ?? []).map((r) => ({ value: r, label: r }))],
            selected: filters.role,
            onSelect: (role) => patch({ role }),
          },
        ]}
      />

      <DatePickerModal
        t={t}
        visible={dateOpen}
        title="Choose a day"
        value={filters.date}
        maxDate={today()}
        onCancel={() => setDateOpen(false)}
        onConfirm={(date) => {
          setDateOpen(false);
          patch({ date });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  date: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, minHeight: 48 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  summaryCell: { width: '50%', paddingHorizontal: 14, paddingVertical: 12 },
  summaryValue: { fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  summaryLabel: { fontSize: 12, marginTop: 2 },
  tab: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingTop: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  name: { fontSize: 15, fontWeight: '700' },
  role: { fontSize: 12, marginTop: 2 },
  activity: { fontSize: 12, fontWeight: '700' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, columnGap: 12, paddingVertical: 14 },
  fact: { flexBasis: '46%', flexGrow: 1 },
  factLabel: { fontSize: 12 },
  factValue: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  factNote: { fontSize: 12, lineHeight: 17, marginTop: 1 },
  more: { flexDirection: 'row', alignItems: 'center', minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth },
  detail: { fontSize: 13, lineHeight: 19 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 40, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  emptyBody: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  button: { minHeight: 44, borderRadius: 10, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
});
