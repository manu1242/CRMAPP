import React, { useState } from 'react';
import { View, Text, FlatList, ActivityIndicator, RefreshControl, TouchableOpacity } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { RotateCcw, ShieldAlert } from 'lucide-react-native';
import { useTheme } from '../../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../../hooks/useBottomNavSpacing';
import { useAuthStore } from '../../../../auth/store/authStore';
import ScreenHeader from '../../../../admin/components/ScreenHeader';
import { subscriptionService, PartnerRefundRow } from '../../../../admin/services/subscriptionService';

const inr = (n?: number | null) => `₹${Math.round(Number(n ?? 0)).toLocaleString('en-IN')}`;
const fmt = (v?: string) => (v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
// Web "My Refunds" opens on Pending; the status filter covers the rest
const STATUSES = [
  { value: 'Pending', label: 'Pending' },
  { value: 'Processed', label: 'Processed' },
  { value: 'All', label: 'All' },
];

/** Web (role Partner) → Subscriptions → "My Refunds" (SubscriptionController.PendingRefunds, scoped to the partner). */
export default function PartnerRefunds() {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const user = useAuthStore((s) => s.user);
  const [status, setStatus] = useState('Pending');

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['partnerRefunds', user?.userId, status],
    queryFn: () => subscriptionService.getPartnerRefunds({ status, page: 1 }).then((r) => r.data),
    enabled: !!user,
  });
  const items: PartnerRefundRow[] = data?.items ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ScreenHeader title="My Refunds" subtitle={data ? `${data.totalCount ?? items.length} · ${inr(data.totalRefundAmount)}` : 'Refunds for cancelled plans'} />
      <FlatList
        data={isLoading || isError ? [] : items}
        keyExtractor={(i) => String(i.transactionId)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpacing + 20, flexGrow: 1, gap: 10 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={[t.brand]} tintColor={t.brand} />}
        ListHeaderComponent={
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 2 }}>
            {STATUSES.map((s) => {
              const on = status === s.value;
              return (
                <TouchableOpacity key={s.value} onPress={() => setStatus(s.value)} style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, justifyContent: 'center', borderColor: on ? t.textPrimary : t.border, backgroundColor: on ? t.textPrimary : t.cardBg }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: on ? t.primaryBg : t.textPrimary }}>{s.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator style={{ marginTop: 40 }} color={t.brand} />
          ) : (
            <View style={{ padding: 28, alignItems: 'center', gap: 8, backgroundColor: t.cardBg, borderRadius: 16, borderWidth: 1, borderColor: t.border }}>
              {isError ? <ShieldAlert size={28} color={t.textMuted} /> : <RotateCcw size={28} color={t.textMuted} />}
              <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>{isError ? "Couldn't load refunds" : 'No refunds'}</Text>
              {isError && <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center' }}>{(error as any)?.response?.data?.message || (error as any)?.message}</Text>}
            </View>
          )
        }
        renderItem={({ item }) => (
          <View style={{ backgroundColor: t.cardBg, borderRadius: 16, borderWidth: 1, borderColor: t.border, padding: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }} numberOfLines={1}>{item.planName || 'Plan cancellation'}</Text>
                <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>{fmt(item.transactionDate)}</Text>
              </View>
              <Text style={{ fontSize: 17, fontWeight: '800', color: t.textPrimary }}>{inr(item.amount)}</Text>
            </View>
            {!!item.description && <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 8 }}>{item.description}</Text>}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, backgroundColor: t.inputBg }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: item.status === 'Pending' ? '#f59e0b' : '#10b981' }} />
              <Text style={{ fontSize: 11, fontWeight: '700', color: t.textPrimary }}>{item.status}</Text>
            </View>
          </View>
        )}
      />
    </View>
  );
}
