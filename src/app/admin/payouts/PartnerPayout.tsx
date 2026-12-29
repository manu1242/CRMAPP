import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, FlatList, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl, Modal, Pressable, Alert, StyleSheet } from 'react-native';
import Toast from 'react-native-toast-message';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { X, Filter, Play, RotateCcw, FileText, Building2, ShieldAlert, ChevronRight } from 'lucide-react-native';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme, AdminThemeTokens } from '../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { useAuthStore } from '../../../auth/store/authStore';
import { usePermissions } from '../../../authorization/hooks/usePermission';
import { usePartnerPlanEligibility } from '../../../admin/hooks/usePartnerPlanEligibility';
import PartnerPlanUpgradeCard from '../../../admin/components/PartnerPlanUpgradeCard';
import { payoutService, PartnerPayoutItem, PartnerPayoutDetailsData, PartnerPayslipData } from '../../../admin/services/payoutService';
import { exportToCSV } from '../../../Services/exportService';
import ScreenHeader from '../../../admin/components/ScreenHeader';
import FilterSheet from '../../../admin/components/FilterSheet';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const STATUSES = ['Pending', 'Processed', 'Paid'];
const STATUS_DOT: Record<string, string> = { Paid: '#10b981', Processed: '#3b82f6', Pending: '#f59e0b' };

const inr = (n?: number | null) => `₹${Math.round(n ?? 0).toLocaleString('en-IN')}`;
// Payout rows store "Jan" or "January" — Details / Payslip want the full name
const fullMonth = (m: string) => MONTHS.find((x) => x.slice(0, 3).toLowerCase() === (m || '').slice(0, 3).toLowerCase()) ?? m;

function StatusPill({ status, t }: { status: string; t: AdminThemeTokens }) {
  return (
    <View style={[styles.pill, { backgroundColor: t.inputBg }]}>
      <View style={[styles.dot, { backgroundColor: STATUS_DOT[status] ?? STATUS_DOT.Pending }]} />
      <Text style={{ fontSize: 11, fontWeight: '700', color: t.textPrimary }}>{status}</Text>
    </View>
  );
}

/* ── Payout card (web: company, contact, period, leads given, converted, commission/sale, total, status) ── */
const PayoutCard = memo(function PayoutCard({
  p,
  t,
  canManage,
  busy,
  onDetails,
  onPaid,
}: {
  p: PartnerPayoutItem;
  t: AdminThemeTokens;
  canManage: boolean;
  busy: boolean;
  onDetails: (p: PartnerPayoutItem) => void;
  onPaid: (p: PartnerPayoutItem) => void;
}) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={() => onDetails(p)} style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <View style={styles.rowBetween}>
        <View style={[styles.avatar, { backgroundColor: t.inputBg }]}>
          <Building2 size={18} color={t.textPrimary} />
        </View>
        <View style={{ flex: 1, paddingHorizontal: 10 }}>
          <Text style={[styles.name, { color: t.textPrimary }]} numberOfLines={1}>{p.companyName}</Text>
          <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }} numberOfLines={1}>
            {p.contactPerson} · {p.month} {p.year}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: t.textPrimary }}>{inr(p.totalCommission)}</Text>
          <StatusPill status={p.status} t={t} />
        </View>
      </View>

      <View style={[styles.grid, { borderTopColor: t.border }]}>
        {[
          ['LEADS GIVEN', String(p.totalLeads ?? 0)],
          ['CONVERTED', `${p.convertedLeads ?? 0} (${p.totalSales} sales)`],
          ['PER SALE', inr(p.fixedCommissionPerSale)],
        ].map(([l, v]) => (
          <View key={l} style={styles.gridCell}>
            <Text style={[styles.label, { color: t.textMuted }]}>{l}</Text>
            <Text style={[styles.value, { color: t.textPrimary }]} numberOfLines={1}>{v}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.actions, { borderTopColor: t.border }]}>
        <Text style={{ flex: 1, fontSize: 12, fontWeight: '600', color: t.textPrimary }}>View details</Text>
        {canManage && p.status !== 'Paid' && (
          <TouchableOpacity onPress={() => onPaid(p)} disabled={busy} style={[styles.primarySmall, { backgroundColor: t.brand, opacity: busy ? 0.6 : 1 }]}>
            {busy ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.primarySmallText}>Mark as Paid</Text>}
          </TouchableOpacity>
        )}
        <ChevronRight size={16} color={t.textMuted} />
      </View>
    </TouchableOpacity>
  );
});

/* ── Screen ───────────────────────────────────────────────────────── */
export default function PartnerPayout() {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const user = useAuthStore((s) => s.user);
  const { canEdit } = usePermissions();
  const qc = useQueryClient();
  const { isEligible: hasPartnerPlanEligibility, isLoading: eligibilityLoading } = usePartnerPlanEligibility();

  const now = new Date();
  const editByRole = canEdit('ChannelPartnerPayout') || canEdit('PartnerCommission');
  // Web Index: view-only roles open on "All Months / All Years"
  const defaultMonth = editByRole ? MONTHS[now.getMonth()] : '';
  const defaultYear = editByRole ? String(now.getFullYear()) : '';
  const [month, setMonth] = useState(defaultMonth);
  const [year, setYear] = useState(defaultYear);
  const [status, setStatus] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [working, setWorking] = useState(false);

  const [details, setDetails] = useState<PartnerPayoutDetailsData | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [payslip, setPayslip] = useState<PartnerPayslipData | null>(null);
  const [payslipLoading, setPayslipLoading] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(id);
  }, [searchInput]);

  const allPeriods = !month && !year;
  const params = useMemo(
    () => ({
      month: month || undefined,
      year: year ? Number(year) : undefined,
      search: search || undefined,
      status: status || undefined,
      partnerId: partnerId ? Number(partnerId) : undefined,
      allPeriods: allPeriods || undefined,
    }),
    [month, year, search, status, partnerId, allPeriods]
  );

  const { data, isLoading, isError, error, refetch, isRefetching, isFetching } = useQuery({
    queryKey: ['partnerPayouts', user?.userId, user?.tenantId, params],
    queryFn: () => payoutService.getPartnerPayouts(params),
    enabled: !!user && hasPartnerPlanEligibility,
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });

  const payouts = data?.data ?? [];
  const summary = data?.summary;
  const partners = data?.partners ?? [];
  const canManage = data?.canEdit ?? editByRole;
  const canExport = data?.canExport ?? false;
  const invalidate = () => qc.invalidateQueries({ queryKey: ['partnerPayouts'] });

  const needPeriod = () => {
    if (month && year) return false;
    Toast.show({ type: 'info', text1: 'Choose a month and year', text2: 'Payouts are processed one month at a time.' });
    setFilterOpen(true);
    return true;
  };

  const runAction = async (fn: () => Promise<any>, okText: string) => {
    setWorking(true);
    try {
      const res = await fn();
      Toast.show({ type: res?.success === false ? 'error' : 'success', text1: res?.message || okText });
      invalidate();
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Failed', text2: e?.response?.data?.message || e?.message });
    } finally {
      setWorking(false);
    }
  };

  const handleProcess = () => {
    if (needPeriod()) return;
    Alert.alert('Process partner payouts?', `Calculate payouts for confirmed partner bookings in ${month} ${year}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Process', onPress: () => runAction(() => payoutService.processPartnerPayouts({ month, year: Number(year) }), 'Partner payouts processed') },
    ]);
  };

  const handleRecalculate = () => {
    if (needPeriod()) return;
    Alert.alert('Recalculate payouts?', `All partner commissions for ${month} ${year} will be recalculated from bookings.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Recalculate',
        style: 'destructive',
        onPress: () => runAction(() => payoutService.recalculatePartnerPayouts({ month, year: Number(year) }), 'Partner payouts recalculated'),
      },
    ]);
  };

  const markPaid = useCallback(
    (p: PartnerPayoutItem) =>
      Alert.alert('Mark as paid?', `Mark ${p.companyName}'s payout of ${inr(p.totalCommission)} as Paid?`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark as Paid',
          onPress: async () => {
            try {
              setBusyId(p.payoutId);
              const res = await payoutService.updatePartnerPayoutStatus({ payoutId: p.payoutId, status: 'Paid' });
              Toast.show({ type: res?.success === false ? 'error' : 'success', text1: res?.message || 'Status updated' });
              qc.invalidateQueries({ queryKey: ['partnerPayouts'] });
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

  // Details / payslip use the payout's own period (not the filter, which may be "All months")
  const openDetails = useCallback(async (p: PartnerPayoutItem) => {
    setDetailsLoading(true);
    setDetails(null);
    try {
      setDetails(await payoutService.getPartnerPayoutDetails(p.partnerId, { month: fullMonth(p.month), year: p.year }));
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Error', text2: e?.response?.data?.message || 'Unable to load payout details' });
    } finally {
      setDetailsLoading(false);
    }
  }, []);

  const openPayslip = async () => {
    const p = details?.payout;
    if (!p) return;
    setPayslipLoading(true);
    try {
      const res: any = await payoutService.getPartnerPayslip({ partnerId: p.partnerId, month: fullMonth(p.month), year: p.year });
      setPayslip(res?.data || res);
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Error', text2: e?.response?.data?.message || 'Unable to load statement' });
    } finally {
      setPayslipLoading(false);
    }
  };

  // Web Export (CSV, same columns as ChannelPartnerPayoutController.Export)
  const handleExport = async () => {
    if (!payouts.length) {
      Toast.show({ type: 'info', text1: 'No payouts to export' });
      return;
    }
    await exportToCSV({
      data: payouts,
      fileName: `Partner_Payouts_${month || 'All'}_${year || 'All'}`,
      columns: [
        { header: 'Partner', key: 'companyName' },
        { header: 'Contact', key: 'contactPerson' },
        { header: 'Month', key: 'month' },
        { header: 'Year', key: 'year' },
        { header: 'Leads', key: 'totalLeads' },
        { header: 'Converted Leads', key: 'convertedLeads' },
        { header: 'Sales', key: 'totalSales' },
        { header: 'Commission per Sale', key: 'fixedCommissionPerSale' },
        { header: 'Total Commission', key: 'totalCommission' },
        { header: 'Status', key: 'status' },
      ],
    });
  };

  const yearOptions = useMemo(() => {
    const y = now.getFullYear();
    return [{ value: '', label: 'All years' }, ...Array.from({ length: 6 }, (_, i) => ({ value: String(y - i), label: String(y - i) }))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeFilterCount = (month !== defaultMonth ? 1 : 0) + (year !== defaultYear ? 1 : 0) + (status ? 1 : 0) + (partnerId ? 1 : 0);
  const resetFilters = () => {
    setMonth(defaultMonth);
    setYear(defaultYear);
    setStatus('');
    setPartnerId('');
  };
  const periodLabel = month && year ? `${month} ${year}` : `${month || 'All months'} · ${year || 'all years'}`;

  if (!eligibilityLoading && !hasPartnerPlanEligibility) {
    return (
      <PartnerPlanUpgradeCard
        title="Partner Payouts Not Included In Your Plan"
        message="Partner commission and payout tracking are only available on plans with Channel Partner capabilities. Upgrade your plan to manage partner payouts."
      />
    );
  }

  const Header = (
    <View style={{ gap: 12, marginBottom: 12 }}>
      {/* Web banner: Total Partners · Total Sales · Avg Commission · Total Payouts */}
      <View style={styles.statsRow}>
        {[
          { label: 'PARTNERS', value: String(summary?.totalPartners ?? 0) },
          { label: 'SALES', value: String(summary?.totalSales ?? 0) },
          { label: 'AVG / SALE', value: inr(summary?.averageCommission) },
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
          {((isFetching && !isRefetching) || working) && <ActivityIndicator size="small" color={t.textMuted} />}
        </View>
        {activeFilterCount > 0 && (
          <TouchableOpacity onPress={resetFilters} hitSlop={8}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: t.textSecondary }}>Clear filters</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const Empty = isLoading || eligibilityLoading ? (
    <View style={{ paddingVertical: 48, alignItems: 'center' }}>
      <ActivityIndicator size="large" color={t.brand} />
      <Text style={{ marginTop: 10, color: t.textSecondary, fontSize: 13 }}>Loading partner payouts...</Text>
    </View>
  ) : isError ? (
    <View style={[styles.empty, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <ShieldAlert size={32} color={t.textMuted} />
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>Couldn't load payouts</Text>
      <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center' }}>{(error as any)?.response?.data?.message || (error as any)?.message}</Text>
    </View>
  ) : (
    <View style={[styles.empty, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <Building2 size={32} color={t.textMuted} />
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>No partner payouts</Text>
      <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center' }}>
        {canManage ? 'Pick a month and tap ▶ to process payouts.' : 'No payouts for the selected period.'}
      </Text>
    </View>
  );

  const d = details?.payout;

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ScreenHeader
        title="Partner Payouts"
        subtitle={periodLabel}
        actions={[
          ...(canManage ? [{ key: 'process', icon: Play, label: 'Process payouts', primary: true, onPress: handleProcess }] : []),
          { key: 'filter', icon: Filter, label: 'Filters', onPress: () => setFilterOpen(true), active: activeFilterCount > 0, badge: activeFilterCount || undefined },
        ]}
        search={{ value: searchInput, onChangeText: setSearchInput, placeholder: 'Search company or contact...' }}
        menu={[
          ...(canManage ? [{ key: 'recalc', label: 'Recalculate payouts', icon: RotateCcw, onPress: handleRecalculate }] : []),
          ...(canExport ? [{ key: 'csv', label: 'Export CSV (.csv)', icon: FileText, onPress: handleExport }] : []),
        ]}
      />

      <FilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        canReset={activeFilterCount > 0}
        onReset={() => { resetFilters(); setFilterOpen(false); }}
        sections={[
          { key: 'month', title: 'Month', options: [{ value: '', label: 'All months' }, ...MONTHS.map((m) => ({ value: m, label: m }))], selected: month, onSelect: setMonth },
          { key: 'year', title: 'Year', options: yearOptions, selected: year, onSelect: setYear },
          { key: 'status', title: 'Status', options: [{ value: '', label: 'All' }, ...STATUSES.map((s) => ({ value: s, label: s }))], selected: status, onSelect: setStatus },
          ...(partners.length > 1
            ? [
                {
                  key: 'partner',
                  title: 'Partner',
                  options: [{ value: '', label: 'All partners' }, ...partners.map((p) => ({ value: String(p.partnerId), label: p.companyName }))],
                  selected: partnerId,
                  onSelect: setPartnerId,
                },
              ]
            : []),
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
                    <Text style={{ fontSize: 18, fontWeight: '800', color: t.textPrimary }}>{d.companyName}</Text>
                    <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>
                      {d.month} {d.year}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setDetails(null)} style={[styles.closeBtn, { backgroundColor: t.inputBg }]} hitSlop={6}>
                    <X size={17} color={t.textSecondary} />
                  </TouchableOpacity>
                </View>

                <ScrollView style={{ marginTop: 14 }} contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
                  <View style={[styles.box, { borderColor: t.border }]}>
                    {[
                      ['Commission per sale', inr(d.fixedCommissionPerSale)],
                      ['Confirmed sales', String(d.totalSales ?? 0)],
                      ['Conversion rate', `${details?.performance?.conversionRatePercentage?.toFixed(1) ?? '0.0'}%`],
                    ].map(([l, v]) => (
                      <View key={l} style={[styles.rowBetween, { paddingVertical: 5 }]}>
                        <Text style={{ fontSize: 13, color: t.textSecondary }}>{l}</Text>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary }}>{v}</Text>
                      </View>
                    ))}
                    <View style={[styles.rowBetween, { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 10, marginTop: 6 }]}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }}>Total commission</Text>
                      <Text style={{ fontSize: 18, fontWeight: '800', color: t.textPrimary }}>{inr(d.totalCommission)}</Text>
                    </View>
                  </View>

                  <Text style={[styles.label, { color: t.textMuted }]}>CONFIRMED BOOKINGS ({details?.commissionLogs?.length ?? 0})</Text>
                  {!details?.commissionLogs?.length ? (
                    <Text style={{ fontSize: 12, color: t.textMuted }}>No confirmed bookings for this month.</Text>
                  ) : (
                    details.commissionLogs.map((log) => (
                      <View key={log.logId} style={[styles.rowBetween, styles.logRow, { borderColor: t.border }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 13, fontWeight: '600', color: t.textPrimary }} numberOfLines={1}>
                            {log.customerName} · {log.propertyName}
                            {log.flatName ? ` (${log.flatName})` : ''}
                          </Text>
                          <Text style={{ fontSize: 11, color: t.textMuted }}>{log.saleDate}</Text>
                        </View>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary }}>+{inr(log.fixedCommissionAmount)}</Text>
                      </View>
                    ))
                  )}
                </ScrollView>

                <TouchableOpacity onPress={openPayslip} disabled={payslipLoading} style={[styles.bigBtn, { backgroundColor: t.brand, marginTop: 12 }]}>
                  {payslipLoading ? <ActivityIndicator color="#fff" /> : <FileText size={15} color="#fff" />}
                  <Text style={styles.bigBtnText}>View statement</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Statement (web Payslip) */}
      <Modal visible={!!payslip} transparent animationType="fade" onRequestClose={() => setPayslip(null)}>
        <View style={[styles.overlay, { justifyContent: 'center', padding: 20 }]}>
          <View style={[styles.payslip, { backgroundColor: t.cardBg }]}>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: t.textPrimary }}>Commission statement</Text>
              <TouchableOpacity onPress={() => setPayslip(null)} style={[styles.closeBtn, { backgroundColor: t.inputBg }]} hitSlop={6}>
                <X size={17} color={t.textSecondary} />
              </TouchableOpacity>
            </View>
            {payslip && (
              <>
                <Text style={{ fontSize: 13, color: t.textSecondary, marginTop: 4 }}>
                  {payslip.companyName} · {payslip.contactPerson} · {payslip.month} {payslip.year}
                </Text>
                {[
                  ['Confirmed sales', String(payslip.totalSales ?? 0)],
                  ['Commission earned', inr(payslip.commissionEarned)],
                ].map(([l, v]) => (
                  <View key={l} style={[styles.rowBetween, { paddingVertical: 6, marginTop: l === 'Confirmed sales' ? 14 : 0 }]}>
                    <Text style={{ fontSize: 13, color: t.textSecondary }}>{l}</Text>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary }}>{v}</Text>
                  </View>
                ))}
                <View style={[styles.rowBetween, { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 12, marginTop: 8 }]}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }}>Net payable</Text>
                  <Text style={{ fontSize: 20, fontWeight: '800', color: t.textPrimary }}>{inr(payslip.netAmount)}</Text>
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
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, fontWeight: '700' },
  grid: { flexDirection: 'row', marginTop: 12, paddingTop: 12, borderTopWidth: 1 },
  gridCell: { flex: 1, paddingRight: 6 },
  label: { fontSize: 10, fontWeight: '700', letterSpacing: 0.4 },
  value: { fontSize: 13, fontWeight: '700', marginTop: 3 },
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
  logRow: { paddingVertical: 10, borderBottomWidth: 1 },
  payslip: { borderRadius: 20, padding: 20 },
});
