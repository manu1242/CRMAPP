import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, FlatList, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl, Modal, Pressable, Alert, StyleSheet } from 'react-native';
import Toast from 'react-native-toast-message';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X, Filter, Play, RotateCcw, FileText, FileSpreadsheet, ShieldAlert, Wallet, ChevronRight } from 'lucide-react-native';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme, AdminThemeTokens } from '../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { useAuthStore } from '../../../auth/store/authStore';
import { usePermissions } from '../../../authorization/hooks/usePermission';
import { payoutService, AgentPayoutItem, AgentPayoutDetailsData, AgentPayslipData } from '../../../admin/services/payoutService';
import { exportToExcel, exportToCSV } from '../../../Services/exportService';
import ScreenHeader from '../../../admin/components/ScreenHeader';
import FilterSheet from '../../../admin/components/FilterSheet';

const MONTHS: [string, string][] = [
  ['Jan', 'January'], ['Feb', 'February'], ['Mar', 'March'], ['Apr', 'April'], ['May', 'May'], ['Jun', 'June'],
  ['Jul', 'July'], ['Aug', 'August'], ['Sep', 'September'], ['Oct', 'October'], ['Nov', 'November'], ['Dec', 'December'],
];
const STATUSES = ['Pending', 'Approved', 'Processed', 'Paid'];
const DANGER = '#ef4444';
// Small status dot only — the pill itself stays neutral
const STATUS_DOT: Record<string, string> = { Paid: '#10b981', Processed: '#3b82f6', Approved: '#3b82f6', Pending: '#f59e0b' };

const inr = (n?: number | null) => `₹${Math.round(n ?? 0).toLocaleString('en-IN')}`;
const days = (n?: number | null) => {
  const v = Number(n ?? 0);
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
};

function StatusPill({ status, t }: { status: string; t: AdminThemeTokens }) {
  return (
    <View style={[styles.pill, { backgroundColor: t.inputBg }]}>
      <View style={[styles.dot, { backgroundColor: STATUS_DOT[status] ?? STATUS_DOT.Pending }]} />
      <Text style={{ fontSize: 11, fontWeight: '700', color: t.textPrimary }}>{status}</Text>
    </View>
  );
}

/* ── Payout card (web row: agent, attendance, sales & commission, base salary, final payout) ── */
const PayoutCard = memo(function PayoutCard({
  p,
  t,
  canManage,
  busy,
  onDetails,
  onPaid,
}: {
  p: AgentPayoutItem;
  t: AdminThemeTokens;
  canManage: boolean;
  busy: boolean;
  onDetails: (p: AgentPayoutItem) => void;
  onPaid: (p: AgentPayoutItem) => void;
}) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={() => onDetails(p)} style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={[styles.name, { color: t.textPrimary }]} numberOfLines={1}>
            {p.agentName}
          </Text>
          <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>
            {[p.agentType, `${p.month} ${p.year}`].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: t.textPrimary }}>{inr(p.finalPayout)}</Text>
          <StatusPill status={p.status} t={t} />
        </View>
      </View>

      <View style={[styles.grid, { borderTopColor: t.border }]}>
        <View style={styles.gridCell}>
          <Text style={[styles.label, { color: t.textMuted }]}>ATTENDANCE</Text>
          <Text style={[styles.value, { color: t.textPrimary }]}>
            {days(p.presentDays)} / {p.workingDays} days
          </Text>
          <Text style={[styles.sub, { color: p.attendanceDeduction > 0 ? DANGER : t.textMuted }]}>
            {p.attendanceDeduction > 0 ? `-${inr(p.attendanceDeduction)}` : `Absent ${days(p.absentDays ?? Math.max(0, p.workingDays - p.presentDays))}`}
          </Text>
        </View>
        <View style={styles.gridCell}>
          <Text style={[styles.label, { color: t.textMuted }]}>SALES</Text>
          <Text style={[styles.value, { color: t.textPrimary }]}>{p.totalSales}</Text>
          <Text style={[styles.sub, { color: t.textSecondary }]}>+{inr(p.commissionAmount)}</Text>
        </View>
        <View style={styles.gridCell}>
          <Text style={[styles.label, { color: t.textMuted }]}>BASE SALARY</Text>
          <Text style={[styles.value, { color: t.textPrimary }]}>{inr(p.baseSalary)}</Text>
        </View>
      </View>

      <View style={[styles.actions, { borderTopColor: t.border }]}>
        <Text style={{ flex: 1, fontSize: 12, fontWeight: '600', color: t.textPrimary }}>View details</Text>
        {canManage && p.status !== 'Paid' && (
          <TouchableOpacity
            onPress={() => onPaid(p)}
            disabled={busy}
            style={[styles.primarySmall, { backgroundColor: t.brand, opacity: busy ? 0.6 : 1 }]}
          >
            {busy ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.primarySmallText}>Mark as Paid</Text>}
          </TouchableOpacity>
        )}
        <ChevronRight size={16} color={t.textMuted} />
      </View>
    </TouchableOpacity>
  );
});

/* ── Screen ───────────────────────────────────────────────────────── */
export default function AgentPayout() {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const user = useAuthStore((s) => s.user);
  const { canEdit } = usePermissions();
  const qc = useQueryClient();

  const now = new Date();
  const editByRole = canEdit('AgentPayout');
  // Web Index: view-only roles open on "All Months / All Years"
  const [month, setMonth] = useState<string>(() => (editByRole ? MONTHS[now.getMonth()][0] : ''));
  const [year, setYear] = useState<string>(() => (editByRole ? String(now.getFullYear()) : ''));
  const [status, setStatus] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);

  const [details, setDetails] = useState<AgentPayoutDetailsData | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [payslip, setPayslip] = useState<AgentPayslipData | null>(null);
  const [payslipLoading, setPayslipLoading] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(id);
  }, [searchInput]);

  const allPeriods = !month || !year;
  const params = useMemo(
    () => ({
      month: month || undefined,
      year: year ? Number(year) : undefined,
      search: search || undefined,
      status: status || undefined,
      allPeriods: allPeriods || undefined,
    }),
    [month, year, search, status, allPeriods]
  );

  const { data, isLoading, isError, error, refetch, isRefetching, isFetching } = useQuery({
    queryKey: ['agentPayouts', user?.userId, user?.tenantId, params],
    queryFn: () => payoutService.getAgentPayouts(params as any),
    enabled: !!user,
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });

  const payouts = data?.data ?? [];
  const summary = data?.summary;
  // Server flags (web Index.cshtml canEditPayouts / canExportPayouts); role permission as the fallback
  const canManage = data?.canEdit ?? editByRole;
  const canExport = data?.canExport ?? false;
  const invalidate = () => qc.invalidateQueries({ queryKey: ['agentPayouts'] });

  const processMut = useMutation({
    mutationFn: () => payoutService.processAgentPayouts({ month, year: Number(year) }),
    onSuccess: (res: any) => {
      Toast.show({ type: res?.success === false ? 'error' : 'success', text1: res?.message || 'Payouts processed successfully' });
      invalidate();
    },
    onError: (e: any) => Toast.show({ type: 'error', text1: 'Process failed', text2: e?.response?.data?.message || e?.message }),
  });

  const resetMut = useMutation({
    mutationFn: () => payoutService.resetAgentPayoutStatuses(),
    onSuccess: (res: any) => {
      Toast.show({ type: 'success', text1: 'Statuses reset', text2: res?.message });
      invalidate();
    },
    onError: (e: any) => Toast.show({ type: 'error', text1: 'Reset failed', text2: e?.response?.data?.message || e?.message }),
  });

  const handleProcess = () => {
    if (!month || !year) {
      Toast.show({ type: 'info', text1: 'Choose a month and year', text2: 'Payouts are processed one month at a time.' });
      setFilterOpen(true);
      return;
    }
    const full = MONTHS.find((m) => m[0] === month)?.[1];
    Alert.alert('Process payouts?', `Process payouts for ${full} ${year} for ${data?.eligibleAgents ?? 'all'} approved agent(s)?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Process', onPress: () => processMut.mutate() },
    ]);
  };

  const handleReset = () =>
    Alert.alert('Reset statuses?', 'All payouts that are not Paid will be set back to Pending.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: () => resetMut.mutate() },
    ]);

  const markPaid = useCallback(
    (p: AgentPayoutItem) =>
      Alert.alert('Mark as paid?', `Mark ${p.agentName}'s payout of ${inr(p.finalPayout)} as Paid?`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark as Paid',
          onPress: async () => {
            try {
              setBusyId(p.payoutId);
              const res = await payoutService.updateAgentPayoutStatus({ payoutId: p.payoutId, status: 'Paid' });
              Toast.show({ type: 'success', text1: res?.message || 'Status updated' });
              qc.invalidateQueries({ queryKey: ['agentPayouts'] });
            } catch (e: any) {
              Toast.show({ type: 'error', text1: 'Update failed', text2: e?.response?.data?.message || e?.message });
            } finally {
              setBusyId(null);
            }
          },
        },
      ]),
    [qc]
  );

  const openDetails = useCallback(
    async (p: AgentPayoutItem) => {
      setDetailsLoading(true);
      setDetails(null);
      try {
        const full = MONTHS.find((m) => m[0] === p.month || m[1] === p.month)?.[1] ?? p.month;
        const res = await payoutService.getAgentPayoutDetails(p.agentId, { month: full, year: p.year });
        setDetails(res);
        // Details recalculates live attendance on the server (web parity) — refresh the list values
        qc.invalidateQueries({ queryKey: ['agentPayouts'] });
      } catch (e: any) {
        Toast.show({ type: 'error', text1: 'Error', text2: e?.response?.data?.message || 'Unable to load payout details' });
      } finally {
        setDetailsLoading(false);
      }
    },
    [qc]
  );

  const openPayslip = async () => {
    if (!details) return;
    setPayslipLoading(true);
    try {
      setPayslip(await payoutService.getAgentPayslip({ agentId: details.payout.agentId, month: details.payout.month, year: details.payout.year }));
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Error', text2: e?.response?.data?.message || 'Unable to load payslip' });
    } finally {
      setPayslipLoading(false);
    }
  };

  // Web export (Excel / CSV) of the filtered payouts
  const handleExport = async (kind: 'excel' | 'csv') => {
    if (!payouts.length) {
      Toast.show({ type: 'info', text1: 'No payouts to export' });
      return;
    }
    setExporting(true);
    try {
      const columns = [
        { header: 'Agent', key: 'agentName' },
        { header: 'Type', key: 'agentType' },
        { header: 'Month', key: 'month' },
        { header: 'Year', key: 'year' },
        { header: 'Present Days', key: 'presentDays', formatter: (v: any) => days(v) },
        { header: 'Working Days', key: 'workingDays' },
        { header: 'Absent Days', key: 'absentDays', formatter: (v: any) => days(v) },
        { header: 'Attendance Deduction', key: 'attendanceDeduction' },
        { header: 'Total Sales', key: 'totalSales' },
        { header: 'Commission', key: 'commissionAmount' },
        { header: 'Base Salary', key: 'baseSalary' },
        { header: 'Final Payout', key: 'finalPayout' },
        { header: 'Status', key: 'status' },
      ];
      const fileName = `Agent_Payouts_${month || 'All'}_${year || 'All'}`;
      if (kind === 'excel') await exportToExcel({ data: payouts, fileName, sheetName: 'Agent Payouts', columns });
      else await exportToCSV({ data: payouts, fileName, columns });
    } finally {
      setExporting(false);
    }
  };

  const yearOptions = useMemo(() => {
    const y = now.getFullYear();
    return [{ value: '', label: 'All years' }, ...Array.from({ length: 6 }, (_, i) => ({ value: String(y - i), label: String(y - i) }))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const defaultMonth = editByRole ? MONTHS[now.getMonth()][0] : '';
  const defaultYear = editByRole ? String(now.getFullYear()) : '';
  const activeFilterCount = (month !== defaultMonth ? 1 : 0) + (year !== defaultYear ? 1 : 0) + (status ? 1 : 0);
  const resetFilters = () => {
    setMonth(defaultMonth);
    setYear(defaultYear);
    setStatus('');
  };

  const periodLabel = month && year ? `${MONTHS.find((m) => m[0] === month)?.[1]} ${year}` : [month ? MONTHS.find((m) => m[0] === month)?.[1] : 'All months', year || 'all years'].join(' · ');

  const Header = (
    <View style={{ gap: 12, marginBottom: 12 }}>
      {/* Web banner: Total Agents · Total Sales · Commission · Total Payouts */}
      <View style={styles.statsRow}>
        {[
          { label: 'AGENTS', value: String(summary?.totalAgents ?? 0) },
          { label: 'SALES', value: String(summary?.totalSales ?? 0) },
          { label: 'COMMISSION', value: inr(summary?.totalCommission) },
          { label: 'PAYOUTS', value: inr(summary?.totalPayouts) },
        ].map((s) => (
          <View key={s.label} style={[styles.stat, { backgroundColor: t.cardBg, borderColor: t.border }]}>
            <Text style={[styles.statValue, { color: t.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>{s.value}</Text>
            <Text style={[styles.statLabel, { color: t.textSecondary }]} numberOfLines={1}>{s.label}</Text>
          </View>
        ))}
      </View>
      <View style={styles.rowBetween}>
        <View style={[styles.rowCenter, { gap: 8 }]}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>
            {payouts.length} {payouts.length === 1 ? 'payout' : 'payouts'}
          </Text>
          {((isFetching && !isRefetching) || processMut.isPending || resetMut.isPending || exporting) && <ActivityIndicator size="small" color={t.textMuted} />}
        </View>
        {activeFilterCount > 0 && (
          <TouchableOpacity onPress={resetFilters} hitSlop={8}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: t.textSecondary }}>Clear filters</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const Empty = isLoading ? (
    <View style={{ paddingVertical: 48, alignItems: 'center' }}>
      <ActivityIndicator size="large" color={t.brand} />
      <Text style={{ marginTop: 10, color: t.textSecondary, fontSize: 13 }}>Loading payouts...</Text>
    </View>
  ) : isError ? (
    <View style={[styles.empty, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <ShieldAlert size={32} color={t.textMuted} />
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>Couldn't load payouts</Text>
      <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center' }}>{(error as any)?.response?.data?.message || (error as any)?.message}</Text>
    </View>
  ) : (
    <View style={[styles.empty, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <Wallet size={32} color={t.textMuted} />
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>No payouts found</Text>
      <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center' }}>
        {canManage ? 'Pick a month and tap ▶ to process payouts.' : 'No payouts for the selected period.'}
      </Text>
    </View>
  );

  const d = details?.payout;
  const dayRecs = details?.attendanceSummary.attendanceRecords ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      {/* Shared list header: back · title · ▶ process · filter · search · ⋮ */}
      <ScreenHeader
        title="Agent Payouts"
        subtitle={periodLabel}
        actions={[
          ...(canManage ? [{ key: 'process', icon: Play, label: 'Process payouts', primary: true, onPress: handleProcess }] : []),
          { key: 'filter', icon: Filter, label: 'Filters', onPress: () => setFilterOpen(true), active: activeFilterCount > 0, badge: activeFilterCount || undefined },
        ]}
        search={{ value: searchInput, onChangeText: setSearchInput, placeholder: 'Search by agent name...' }}
        menu={[
          ...(canManage ? [{ key: 'reset', label: 'Reset statuses', icon: RotateCcw, onPress: handleReset }] : []),
          ...(canExport
            ? [
                { key: 'excel', label: 'Export Excel (.xlsx)', icon: FileSpreadsheet, onPress: () => handleExport('excel') },
                { key: 'csv', label: 'Export CSV (.csv)', icon: FileText, onPress: () => handleExport('csv') },
              ]
            : []),
        ]}
      />

      <FilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        canReset={activeFilterCount > 0}
        onReset={() => { resetFilters(); setFilterOpen(false); }}
        sections={[
          { key: 'month', title: 'Month', options: [{ value: '', label: 'All months' }, ...MONTHS.map(([v, l]) => ({ value: v, label: l }))], selected: month, onSelect: setMonth },
          { key: 'year', title: 'Year', options: yearOptions, selected: year, onSelect: setYear },
          { key: 'status', title: 'Status', options: [{ value: '', label: 'All' }, ...STATUSES.map((s) => ({ value: s, label: s }))], selected: status, onSelect: setStatus },
        ]}
      />

      <FlatList
        data={isLoading || isError ? [] : payouts}
        keyExtractor={(p) => String(p.payoutId)}
        renderItem={({ item }) => (
          <PayoutCard p={item} t={t} canManage={canManage} busy={busyId === item.payoutId} onDetails={openDetails} onPaid={markPaid} />
        )}
        ListHeaderComponent={Header}
        ListEmptyComponent={Empty}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpacing + 20, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={[t.brand]} tintColor={t.brand} />}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={6}
        windowSize={7}
      />

      {/* Details sheet (web Details page) */}
      <Modal visible={!!details || detailsLoading} transparent animationType="slide" onRequestClose={() => setDetails(null)}>
        <View style={styles.overlay}>
          <Pressable style={{ flex: 1 }} onPress={() => { setDetails(null); setDetailsLoading(false); }} />
          <View style={[styles.sheet, { backgroundColor: t.cardBg, maxHeight: '88%' }]}>
            <View style={[styles.handle, { backgroundColor: t.border }]} />
            {detailsLoading || !d ? (
              <ActivityIndicator color={t.textMuted} style={{ marginVertical: 40 }} />
            ) : (
              <>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 18, fontWeight: '800', color: t.textPrimary }}>{d.agentName}</Text>
                    <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>
                      {d.agentType} · {d.month} {d.year}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setDetails(null)} style={[styles.closeBtn, { backgroundColor: t.inputBg }]} hitSlop={6}>
                    <X size={17} color={t.textSecondary} />
                  </TouchableOpacity>
                </View>

                <ScrollView style={{ marginTop: 14 }} contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
                  <View style={[styles.box, { borderColor: t.border }]}>
                    {[
                      ['Base salary', inr(d.baseSalary), t.textPrimary],
                      ['Attendance deduction', `-${inr(d.attendanceDeduction)}`, d.attendanceDeduction > 0 ? DANGER : t.textPrimary],
                      ['Commission', `+${inr(d.commissionAmount)}`, t.textPrimary],
                    ].map(([l, v, c]) => (
                      <View key={l} style={[styles.rowBetween, { paddingVertical: 5 }]}>
                        <Text style={{ fontSize: 13, color: t.textSecondary }}>{l}</Text>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: c }}>{v}</Text>
                      </View>
                    ))}
                    <View style={[styles.rowBetween, { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 10, marginTop: 6 }]}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }}>Final payout</Text>
                      <Text style={{ fontSize: 18, fontWeight: '800', color: t.textPrimary }}>{inr(d.finalPayout)}</Text>
                    </View>
                    <View style={{ alignSelf: 'flex-end', marginTop: 6 }}>
                      <StatusPill status={d.status} t={t} />
                    </View>
                  </View>

                  <Text style={[styles.label, { color: t.textMuted }]}>ATTENDANCE</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {[
                      ['Working days', String(details!.attendanceSummary.workingDays)],
                      ['Present', days(details!.attendanceSummary.presentEquivalentDays)],
                      ['Absent', days(details!.attendanceSummary.absentEquivalentDays)],
                    ].map(([l, v]) => (
                      <View key={l} style={[styles.miniStat, { borderColor: t.border }]}>
                        <Text style={{ fontSize: 16, fontWeight: '800', color: t.textPrimary }}>{v}</Text>
                        <Text style={{ fontSize: 11, color: t.textMuted }}>{l}</Text>
                      </View>
                    ))}
                  </View>
                  {dayRecs.length > 0 && (
                    <View style={styles.dayGrid}>
                      {dayRecs.map((r) => {
                        const ok = r.status === 'Present';
                        const half = r.status === 'Half Day' || r.status === 'HalfDay';
                        return (
                          <View key={r.date} style={[styles.dayCell, { backgroundColor: ok ? t.textPrimary : t.inputBg, opacity: half ? 0.55 : 1 }]}>
                            <Text style={{ fontSize: 11, fontWeight: '700', color: ok ? t.primaryBg : t.textMuted }}>{Number(r.date.slice(8, 10))}</Text>
                          </View>
                        );
                      })}
                    </View>
                  )}

                  <Text style={[styles.label, { color: t.textMuted }]}>COMMISSION ({details!.commissionLogs.length})</Text>
                  {details!.commissionLogs.length === 0 ? (
                    <Text style={{ fontSize: 12, color: t.textMuted }}>No commission for this month.</Text>
                  ) : (
                    details!.commissionLogs.map((c) => (
                      <View key={c.logId} style={[styles.rowBetween, styles.logRow, { borderColor: t.border }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 13, fontWeight: '600', color: t.textPrimary }} numberOfLines={1}>
                            {c.propertyName}
                            {c.flatName && c.flatName !== 'N/A' ? ` · ${c.flatName}` : ''}
                          </Text>
                          <Text style={{ fontSize: 11, color: t.textMuted }}>
                            {c.saleDate}
                            {c.saleAmount ? ` · Sale ${inr(c.saleAmount)}` : ''}
                            {c.commissionPercentage ? ` · ${c.commissionPercentage}%` : ''}
                          </Text>
                        </View>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary }}>+{inr(c.commissionAmount)}</Text>
                      </View>
                    ))
                  )}
                </ScrollView>

                <TouchableOpacity onPress={openPayslip} disabled={payslipLoading} style={[styles.bigBtn, { backgroundColor: t.brand, marginTop: 12 }]}>
                  {payslipLoading ? <ActivityIndicator color="#fff" /> : <FileText size={15} color="#fff" />}
                  <Text style={styles.bigBtnText}>View payslip</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Payslip */}
      <Modal visible={!!payslip} transparent animationType="fade" onRequestClose={() => setPayslip(null)}>
        <View style={[styles.overlay, { justifyContent: 'center', padding: 20 }]}>
          <View style={[styles.payslip, { backgroundColor: t.cardBg }]}>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: t.textPrimary }}>Payslip</Text>
              <TouchableOpacity onPress={() => setPayslip(null)} style={[styles.closeBtn, { backgroundColor: t.inputBg }]} hitSlop={6}>
                <X size={17} color={t.textSecondary} />
              </TouchableOpacity>
            </View>
            {payslip && (
              <>
                <Text style={{ fontSize: 13, color: t.textSecondary, marginTop: 4 }}>
                  {payslip.agentName} · {payslip.designation} · {payslip.month} {payslip.year}
                </Text>
                <Text style={[styles.label, { color: t.textMuted, marginTop: 16 }]}>EARNINGS</Text>
                {[
                  ['Base salary', payslip.earnings.baseSalary],
                  ['Commission earned', payslip.earnings.commissionEarned],
                  ['Gross earnings', payslip.earnings.grossEarnings],
                ].map(([l, v]) => (
                  <View key={l as string} style={[styles.rowBetween, { paddingVertical: 5 }]}>
                    <Text style={{ fontSize: 13, color: t.textSecondary }}>{l}</Text>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary }}>{inr(v as number)}</Text>
                  </View>
                ))}
                <Text style={[styles.label, { color: t.textMuted, marginTop: 12 }]}>DEDUCTIONS</Text>
                <View style={[styles.rowBetween, { paddingVertical: 5 }]}>
                  <Text style={{ fontSize: 13, color: t.textSecondary }}>Attendance deduction</Text>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: payslip.deductions.attendanceDeduction > 0 ? DANGER : t.textPrimary }}>
                    -{inr(payslip.deductions.attendanceDeduction)}
                  </Text>
                </View>
                <View style={[styles.rowBetween, { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 12, marginTop: 8 }]}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }}>Net salary</Text>
                  <Text style={{ fontSize: 20, fontWeight: '800', color: t.textPrimary }}>{inr(payslip.netSalary)}</Text>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },

  statsRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4, borderRadius: 14, borderWidth: 1 },
  statValue: { fontSize: 15, fontWeight: '800' },
  statLabel: { fontSize: 9, fontWeight: '700', marginTop: 3, letterSpacing: 0.3 },

  card: { borderRadius: 16, borderWidth: 1, padding: 14 },
  name: { fontSize: 15, fontWeight: '700' },
  grid: { flexDirection: 'row', marginTop: 12, paddingTop: 12, borderTopWidth: 1 },
  gridCell: { flex: 1, paddingRight: 6 },
  label: { fontSize: 10, fontWeight: '700', letterSpacing: 0.4 },
  value: { fontSize: 13, fontWeight: '700', marginTop: 3 },
  sub: { fontSize: 11, marginTop: 2, fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1 },
  primarySmall: { height: 34, paddingHorizontal: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  primarySmallText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  bigBtn: { height: 48, borderRadius: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  bigBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },

  empty: { borderRadius: 16, borderWidth: 1, padding: 28, alignItems: 'center', gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 4 },

  overlay: { flex: 1, backgroundColor: 'rgba(2,6,23,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingTop: 10, paddingBottom: 28 },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 10 },
  closeBtn: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  box: { borderRadius: 14, borderWidth: 1, padding: 14 },
  miniStat: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
  dayGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayCell: { width: 34, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  logRow: { paddingVertical: 10, borderBottomWidth: 1 },
  payslip: { borderRadius: 20, padding: 20 },
});
