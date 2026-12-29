import React, { useMemo, useState } from 'react';
import { View, Text, FlatList, ActivityIndicator, RefreshControl } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Filter, Receipt, ShieldAlert } from 'lucide-react-native';
import { useTheme } from '../../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../../hooks/useBottomNavSpacing';
import { useAuthStore } from '../../../../auth/store/authStore';
import ScreenHeader from '../../../../admin/components/ScreenHeader';
import FilterSheet from '../../../../admin/components/FilterSheet';
import { subscriptionService, PartnerTransactionRow } from '../../../../admin/services/subscriptionService';
import { DATE_PRESET_OPTIONS, DatePreset, presetToRange } from '../../../../utils/dateRangePresets';

// Razorpay statuses the web filter offers
const STATUSES = ['', 'captured', 'authorized', 'failed', 'refunded', 'processed'];
const STATUS_DOT: Record<string, string> = { captured: '#10b981', processed: '#10b981', authorized: '#f59e0b', failed: '#ef4444', refunded: '#3b82f6' };
const inr = (paise: number) => `₹${(Number(paise || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const fmt = (unix: number) =>
  unix ? new Date(unix * 1000).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';

/** Web (role Partner) → Subscriptions → "My Transactions" (PartnerTransactionsController.Index). */
export default function PartnerTransactions() {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const user = useAuthStore((s) => s.user);
  const [status, setStatus] = useState('');
  const [range, setRange] = useState<DatePreset>('all');
  const [filterOpen, setFilterOpen] = useState(false);

  const params = useMemo(() => {
    const r = presetToRange(range);
    return { status: status || undefined, fromDate: r.from, toDate: r.to };
  }, [status, range]);

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['partnerTransactions', user?.userId, params],
    queryFn: () => subscriptionService.getPartnerTransactions(params).then((r) => r.data),
    enabled: !!user,
  });
  const items: PartnerTransactionRow[] = data?.items ?? [];
  const active = (status ? 1 : 0) + (range !== 'all' ? 1 : 0);

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ScreenHeader
        title="My Transactions"
        subtitle={data ? `${items.length} ${items.length === 1 ? 'transaction' : 'transactions'}` : 'Payments and refunds'}
        actions={[{ key: 'filter', icon: Filter, label: 'Filters', onPress: () => setFilterOpen(true), active: active > 0, badge: active || undefined }]}
      />
      <FilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        canReset={active > 0}
        onReset={() => { setStatus(''); setRange('all'); setFilterOpen(false); }}
        sections={[
          { key: 'status', title: 'Status', options: STATUSES.map((s) => ({ value: s, label: s ? s[0].toUpperCase() + s.slice(1) : 'All' })), selected: status, onSelect: setStatus },
          { key: 'date', title: 'Date', options: DATE_PRESET_OPTIONS, selected: range, onSelect: (v) => setRange(v as DatePreset) },
        ]}
      />
      <FlatList
        data={isLoading || isError ? [] : items}
        keyExtractor={(i, idx) => `${i.type}-${i.id}-${idx}`}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpacing + 20, flexGrow: 1, gap: 10 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={[t.brand]} tintColor={t.brand} />}
        ListHeaderComponent={
          data?.error ? <Text style={{ fontSize: 12, color: t.textSecondary, marginBottom: 6 }}>{data.error}</Text> : null
        }
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator style={{ marginTop: 40 }} color={t.brand} />
          ) : (
            <View style={{ padding: 28, alignItems: 'center', gap: 8, backgroundColor: t.cardBg, borderRadius: 16, borderWidth: 1, borderColor: t.border }}>
              {isError ? <ShieldAlert size={28} color={t.textMuted} /> : <Receipt size={28} color={t.textMuted} />}
              <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>{isError ? "Couldn't load transactions" : 'No transactions'}</Text>
              {isError && <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center' }}>{(error as any)?.response?.data?.message || (error as any)?.message}</Text>}
            </View>
          )
        }
        renderItem={({ item }) => (
          <View style={{ backgroundColor: t.cardBg, borderRadius: 16, borderWidth: 1, borderColor: t.border, padding: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>{item.type === 'refund' ? 'Refund' : 'Payment'}</Text>
                <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }} numberOfLines={1}>
                  {item.id} · {item.method}
                </Text>
              </View>
              <Text style={{ fontSize: 17, fontWeight: '800', color: t.textPrimary }}>
                {item.type === 'refund' ? '-' : ''}
                {inr(item.amount)}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
              <Text style={{ fontSize: 12, color: t.textSecondary }}>{fmt(item.created_at)}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, backgroundColor: t.inputBg }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: STATUS_DOT[item.status] ?? t.textMuted }} />
                <Text style={{ fontSize: 11, fontWeight: '700', color: t.textPrimary }}>{item.status}</Text>
              </View>
            </View>
          </View>
        )}
      />
    </View>
  );
}
