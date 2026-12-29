import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Layers, Bookmark, CreditCard, RotateCcw, Award, FileText, ChevronRight, Receipt } from 'lucide-react-native';
import { usePermissions } from '../../../authorization/hooks/usePermission';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { useAuthStore } from '../../../auth/store/authStore';
import { useCrmTransactions } from '../../../admin/hooks/useSubscriptionHooks';
import { subscriptionService } from '../../../admin/services/subscriptionService';
import ScreenHeader from '../../../admin/components/ScreenHeader';

/**
 * Web sidebar "Subscriptions" group (Partner role also gets My Plan / My Transactions / My Refunds):
 *  • everyone with Subscription access → My CRM Plan, CRM Transactions
 *  • plans that include channel partners (MaxPartners > 0) → also Subscription Plans, Partner Subscriptions,
 *    Payment Transactions, Pending Refunds (partner billing).
 */
export default function SubscriptionsHubScreen() {
  const router = useRouter();
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const user = useAuthStore((s) => s.user);
  const { isPartner } = usePermissions();

  const plan = useQuery({
    queryKey: ['saasPlan', user?.tenantId],
    queryFn: () => subscriptionService.getSaasPlan().then((r) => r.data),
    enabled: !!user,
    staleTime: 30 * 1000,
  });
  const tx = useCrmTransactions({ page: 1, pageSize: 5 });

  const sub = plan.data?.currentSubscription ?? null;
  const hasPartnerFeature = (sub ? plan.data?.usage?.maxPartners ?? 0 : 0) !== 0;
  const txCount = tx.data?.data?.stats?.totalTransactions ?? tx.data?.data?.totalCount;

  const modules = [
    ...(hasPartnerFeature
      ? [
          { id: 'plans', title: 'Subscription Plans', subtitle: 'Plans you offer to channel partners', route: '/admin/subscriptions/plans', icon: Layers },
          { id: 'partner-subs', title: 'Partner Subscriptions', subtitle: 'Partner billing and assigned plans', route: '/admin/subscriptions/partnersubscriptions', icon: Bookmark },
          { id: 'payments', title: 'Payment Transactions', subtitle: 'Partner payments received', route: '/admin/subscriptions/razorpay', icon: CreditCard },
          { id: 'refunds', title: 'Pending Refunds', subtitle: 'Cancellation refund requests', route: '/admin/subscriptions/pendingrefunds', icon: RotateCcw },
        ]
      : []),
    // Web (role Partner): My Plan · My Transactions · My Refunds
    ...(isPartner
      ? [
          { id: 'partner-plan', title: 'My Plan', subtitle: 'Your partner plan, upgrades and renewals', route: '/admin/subscriptions/partner/myplan', icon: Award },
          { id: 'partner-tx', title: 'My Transactions', subtitle: 'Your payments and refunds', route: '/admin/subscriptions/partner/transactions', icon: Receipt },
          { id: 'partner-refunds', title: 'My Refunds', subtitle: 'Refunds for cancelled plans', route: '/admin/subscriptions/partner/refunds', icon: RotateCcw },
        ]
      : []),
    { id: 'my-plan', title: 'My CRM Plan', subtitle: 'Your company plan, usage and upgrades', route: '/admin/subscriptions/crmplans', icon: Award },
    { id: 'crm-tx', title: 'CRM Transactions', subtitle: 'Invoices and payments for your CRM plan', route: '/admin/subscriptions/crmtransactions', icon: FileText },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ScreenHeader title="Subscriptions" subtitle="Plans, transactions and billing" />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpacing + 24, gap: 12 }}
        refreshControl={
          <RefreshControl
            refreshing={plan.isRefetching || tx.isRefetching}
            onRefresh={() => {
              plan.refetch();
              tx.refetch();
            }}
            colors={[t.brand]}
            tintColor={t.brand}
          />
        }
      >
        {/* Real values only — "—" while loading or when there is no plan */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            { l: 'PLAN', v: sub?.planName ?? (plan.isLoading ? '—' : 'None') },
            { l: 'DAYS LEFT', v: sub ? String(sub.daysRemaining) : '—' },
            { l: 'INVOICES', v: txCount != null ? String(txCount) : '—' },
          ].map((s) => (
            <View key={s.l} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4, borderRadius: 14, borderWidth: 1, borderColor: t.border, backgroundColor: t.cardBg }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: t.textPrimary }} numberOfLines={1} adjustsFontSizeToFit>{s.v}</Text>
              <Text style={{ fontSize: 9, fontWeight: '700', color: t.textSecondary, marginTop: 3, letterSpacing: 0.3 }}>{s.l}</Text>
            </View>
          ))}
        </View>

        {modules.map((m) => {
          const Icon = m.icon;
          return (
            <TouchableOpacity
              key={m.id}
              onPress={() => router.push(m.route as any)}
              activeOpacity={0.8}
              style={{ backgroundColor: t.cardBg, borderRadius: 16, borderWidth: 1, borderColor: t.border, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
            >
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: t.inputBg, alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={19} color={t.textPrimary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>{m.title}</Text>
                <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>{m.subtitle}</Text>
              </View>
              <ChevronRight size={17} color={t.textMuted} />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}
