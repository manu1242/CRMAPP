import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl, Modal, Pressable, Alert, StyleSheet } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import Toast from 'react-native-toast-message';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { X, Check, ShieldAlert, CalendarClock, Receipt, RotateCcw } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../../hooks/useBottomNavSpacing';
import { useAuthStore } from '../../../../auth/store/authStore';
import ScreenHeader from '../../../../admin/components/ScreenHeader';
import { subscriptionService, PartnerPlanOption, SaasUpgradeType } from '../../../../admin/services/subscriptionService';
import { PLAN_PURCHASES_ENABLED } from '../../../../config/billing';

const inr = (n?: number | null) => `₹${Math.round(Number(n ?? 0)).toLocaleString('en-IN')}`;
const limit = (n?: number) => (n === -1 ? 'Unlimited' : String(n ?? 0));
const errText = (e: any, fb: string) => e?.response?.data?.message || e?.message || fb;

type Calc = { plan: PartnerPlanOption; billingCycle: string; upgradeType: SaasUpgradeType; data: any };

/** Web (role Partner) → Subscriptions → "My Plan" (SubscriptionController.MyPlan). */
export default function PartnerMyPlan() {
  const router = useRouter();
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['partnerPlan', user?.userId, user?.tenantId],
    queryFn: () => subscriptionService.getPartnerPlan().then((r) => r.data),
    enabled: !!user,
    staleTime: 30 * 1000,
  });

  const [cycles, setCycles] = useState<Record<number, string>>({});
  const [upgradeType, setUpgradeType] = useState<SaasUpgradeType>('immediate');
  const [busyPlan, setBusyPlan] = useState<number | null>(null);
  const [calc, setCalc] = useState<Calc | null>(null);
  const [paying, setPaying] = useState(false);
  const [working, setWorking] = useState(false);

  const sub = data?.currentSubscription ?? null;
  const scheduled = data?.scheduledSubscription ?? null;
  const plans = data?.availablePlans ?? [];
  const hasPaidPlan = !!sub && !sub.isTrial;
  const refresh = () => qc.invalidateQueries({ queryKey: ['partnerPlan'] });

  const cycleFor = (p: PartnerPlanOption) => cycles[p.planId] ?? (p.monthlyPrice > 0 ? 'monthly' : 'annual');

  // Web CalculateUpgrade — numbers come from the server
  const openCalc = async (p: PartnerPlanOption) => {
    const billingCycle = cycleFor(p);
    const type: SaasUpgradeType = hasPaidPlan ? upgradeType : 'immediate';
    setBusyPlan(p.planId);
    try {
      const res = await subscriptionService.calculatePartnerUpgrade({ newPlanId: p.planId, billingCycle, upgradeType: type });
      if (res?.success && res.calculation) setCalc({ plan: p, billingCycle, upgradeType: type, data: res.calculation });
      else
        Toast.show({
          type: 'error',
          text1: res?.insufficientAmount ? 'Not enough credit' : 'Not available',
          text2: res?.message || 'This change could not be calculated. Try "Start now" instead.',
        });
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Calculation failed', text2: errText(e, 'Please try again.') });
    } finally {
      setBusyPlan(null);
    }
  };

  // Server prices the change again and returns the hosted payment page (or activates a covered change)
  const confirm = async () => {
    if (!calc) return;
    setPaying(true);
    try {
      const res = await subscriptionService.partnerCheckout({ newPlanId: calc.plan.planId, billingCycle: calc.billingCycle, upgradeType: calc.upgradeType });
      if (res?.paymentLink) {
        setCalc(null);
        await WebBrowser.openBrowserAsync(res.paymentLink);
        refresh();
        Toast.show({ type: 'info', text1: 'Checking payment', text2: 'Your plan refreshes once the payment is confirmed.' });
        return;
      }
      if (res?.success) {
        Toast.show({ type: 'success', text1: 'Plan updated', text2: res.message || `You are now on ${calc.plan.planName}.` });
        setCalc(null);
        refresh();
      } else {
        Toast.show({ type: 'error', text1: 'Could not continue', text2: res?.message || 'Please try again.' });
      }
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Payment error', text2: errText(e, 'Please try again.') });
    } finally {
      setPaying(false);
    }
  };

  const runAction = async (fn: () => Promise<any>, ok: string) => {
    setWorking(true);
    try {
      const res = await fn();
      Toast.show({ type: res?.success === false ? 'error' : 'success', text1: res?.message || ok });
      refresh();
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Failed', text2: errText(e, 'Please try again.') });
    } finally {
      setWorking(false);
    }
  };

  const cancelPlan = () =>
    Alert.alert('Cancel your plan?', 'Your current plan will be cancelled. Any eligible refund is processed by your admin.', [
      { text: 'Keep plan', style: 'cancel' },
      { text: 'Cancel plan', style: 'destructive', onPress: () => runAction(() => subscriptionService.cancelPartnerPlan(), 'Plan cancelled') },
    ]);

  const cancelScheduled = () =>
    scheduled &&
    Alert.alert('Cancel scheduled plan?', `${scheduled.planName} was scheduled to start on ${scheduled.formattedStartDate}.`, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Cancel it', style: 'destructive', onPress: () => runAction(() => subscriptionService.cancelScheduledPartnerPlan(scheduled.subscriptionId), 'Scheduled plan cancelled') },
    ]);

  const c = calc?.data ?? {};
  const payable = calc ? (calc.upgradeType === 'existing' ? 0 : Number(c.paymentRequired ?? c.adjustedAmount ?? c.newAmount ?? 0)) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ScreenHeader
        title="My Plan"
        subtitle={sub ? `${sub.planName} · ${sub.status}` : 'Your partner plan'}
        menu={[
          { key: 'tx', label: 'My transactions', icon: Receipt, onPress: () => router.push('/admin/subscriptions/partner/transactions' as any) },
          { key: 'refunds', label: 'My refunds', icon: RotateCcw, onPress: () => router.push('/admin/subscriptions/partner/refunds' as any) },
          ...(hasPaidPlan ? [{ key: 'cancel', label: 'Cancel plan', icon: X, onPress: cancelPlan }] : []),
        ]}
      />

      {isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={t.brand} />
        </View>
      ) : isError ? (
        <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border, margin: 16, alignItems: 'center', gap: 6 }]}>
          <ShieldAlert size={30} color={t.textMuted} />
          <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>Couldn't load your plan</Text>
          <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center' }}>{errText(error, 'Something went wrong.')}</Text>
          <TouchableOpacity onPress={() => refetch()} style={[styles.primaryBtn, { backgroundColor: t.brand, marginTop: 8 }]}>
            <Text style={styles.primaryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpacing + 24, gap: 12 }}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={[t.brand]} tintColor={t.brand} />}
        >
          <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}>
            {sub ? (
              <>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.over}>CURRENT PLAN</Text>
                    <Text style={{ fontSize: 22, fontWeight: '800', color: t.textPrimary, marginTop: 2 }}>{sub.planName}</Text>
                    <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>
                      {sub.billingCycle} · {inr(sub.amount)}
                    </Text>
                  </View>
                  <View style={[styles.pill, { backgroundColor: t.inputBg }]}>
                    <View style={[styles.dot, { backgroundColor: sub.status === 'Active' ? '#10b981' : '#f59e0b' }]} />
                    <Text style={{ fontSize: 11, fontWeight: '700', color: t.textPrimary }}>{sub.status}</Text>
                  </View>
                </View>
                <View style={[styles.statRow, { borderTopColor: t.border }]}>
                  {[
                    { l: 'DAYS LEFT', v: String(sub.daysRemaining) },
                    { l: 'ENDS ON', v: sub.formattedEndDate },
                    { l: 'AGENTS', v: limit(data?.limits?.maxAgents) },
                  ].map((s) => (
                    <View key={s.l} style={{ flex: 1 }}>
                      <Text style={styles.over}>{s.l}</Text>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary, marginTop: 3 }} numberOfLines={1}>{s.v}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <View style={{ alignItems: 'center', gap: 6, paddingVertical: 8 }}>
                <ShieldAlert size={26} color={t.textMuted} />
                <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>No active plan</Text>
                <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center' }}>Choose a plan below to continue.</Text>
              </View>
            )}
            {(data?.cancelledWithPendingRefund ?? 0) > 0 && (
              <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 10 }}>A refund for a cancelled plan is being processed.</Text>
            )}
          </View>

          {scheduled && (
            <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
              <CalendarClock size={20} color={t.textPrimary} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }}>{scheduled.planName} scheduled</Text>
                <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>Starts {scheduled.formattedStartDate}</Text>
              </View>
              <TouchableOpacity onPress={cancelScheduled} disabled={working} style={[styles.ghostBtn, { borderColor: t.border }]}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#ef4444' }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>Plans</Text>
            {working && <ActivityIndicator size="small" color={t.textMuted} />}
          </View>

          {!PLAN_PURCHASES_ENABLED ? (
            <Text style={{ fontSize: 12, color: t.textSecondary }}>Plan changes aren't available in the app.</Text>
          ) : (
            hasPaidPlan && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {([
                  { v: 'existing', l: 'Use credit' },
                  { v: 'immediate', l: 'Start now' },
                  { v: 'scheduled', l: 'After current plan' },
                ] as { v: SaasUpgradeType; l: string }[]).map((o) => {
                  const on = upgradeType === o.v;
                  return (
                    <TouchableOpacity key={o.v} onPress={() => setUpgradeType(o.v)} style={[styles.chip, { borderColor: on ? t.textPrimary : t.border, backgroundColor: on ? t.textPrimary : t.cardBg }]}>
                      <Text style={{ fontSize: 13, fontWeight: '600', color: on ? t.primaryBg : t.textPrimary }}>{o.l}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )
          )}

          {plans.map((p) => {
            const sel = cycleFor(p);
            const price = sel === 'annual' ? p.yearlyPrice : p.monthlyPrice;
            const isCurrentChoice = p.isCurrentPlan && sub && sel.toLowerCase() === (sub.billingCycle || '').toLowerCase();
            return (
              <View key={p.planId} style={[styles.card, { backgroundColor: t.cardBg, borderColor: p.isCurrentPlan ? t.textPrimary : t.border }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: t.textPrimary }}>{p.planName}</Text>
                    <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>
                      {limit(p.maxAgents)} agents · {limit(p.maxLeadsPerMonth)} leads/mo
                    </Text>
                  </View>
                  {(p.isCurrentPlan || p.isScheduledPlan) && (
                    <View style={[styles.pill, { backgroundColor: t.inputBg }]}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: t.textPrimary }}>{p.isCurrentPlan ? 'Current' : 'Scheduled'}</Text>
                    </View>
                  )}
                </View>
                <Text style={{ fontSize: 22, fontWeight: '800', color: t.textPrimary, marginTop: 10 }}>{inr(price)}</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  {[
                    ...(p.monthlyPrice > 0 ? [{ v: 'monthly', l: 'Monthly' }] : []),
                    ...(p.yearlyPrice > 0 ? [{ v: 'annual', l: 'Annual' }] : []),
                  ].map((o) => {
                    const on = sel === o.v;
                    return (
                      <TouchableOpacity key={o.v} onPress={() => setCycles((prev) => ({ ...prev, [p.planId]: o.v }))} style={[styles.chipSm, { borderColor: on ? t.textPrimary : t.border, backgroundColor: on ? t.inputBg : 'transparent' }]}>
                        {on && <Check size={12} color={t.textPrimary} />}
                        <Text style={{ fontSize: 12, fontWeight: '600', color: t.textPrimary }}>{o.l}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {PLAN_PURCHASES_ENABLED && (
                  <TouchableOpacity
                    disabled={!!isCurrentChoice || busyPlan === p.planId}
                    onPress={() => openCalc(p)}
                    style={[styles.primaryBtn, { marginTop: 12, backgroundColor: isCurrentChoice ? t.inputBg : t.brand, opacity: busyPlan === p.planId ? 0.6 : 1 }]}
                  >
                    {busyPlan === p.planId ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={[styles.primaryText, isCurrentChoice ? { color: t.textSecondary } : null]}>
                        {isCurrentChoice ? 'Your current plan' : sub ? 'Choose this plan' : 'Subscribe'}
                      </Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
        </ScrollView>
      )}

      <Modal visible={!!calc} transparent animationType="slide" onRequestClose={() => setCalc(null)}>
        <View style={styles.overlay}>
          <Pressable style={{ flex: 1 }} onPress={() => setCalc(null)} />
          <View style={[styles.sheet, { backgroundColor: t.cardBg }]}>
            <View style={[styles.handle, { backgroundColor: t.border }]} />
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: t.textPrimary, flex: 1 }}>
                {calc?.upgradeType === 'scheduled' ? 'Schedule' : 'Switch to'} {calc?.plan.planName}
              </Text>
              <TouchableOpacity onPress={() => setCalc(null)} style={[styles.closeBtn, { backgroundColor: t.inputBg }]}>
                <X size={17} color={t.textSecondary} />
              </TouchableOpacity>
            </View>
            <View style={[styles.box, { borderColor: t.border }]}>
              {[
                ['Plan price', inr(c.newAmount)],
                ...(c.creditAmount != null ? [['Credit from current plan', `-${inr(c.creditAmount)}`]] : []),
                ...(c.remainingAmount != null && calc?.upgradeType === 'existing' ? [['Credit available', inr(c.remainingAmount)]] : []),
                ...(c.convertedDays != null ? [['Days on the new plan', String(c.convertedDays)]] : []),
                ...(c.startDate ? [['Starts', String(c.startDate).slice(0, 10)]] : []),
                ...(c.endDate ? [['Ends', String(c.endDate).slice(0, 10)]] : []),
              ].map(([l, v]) => (
                <View key={l} style={[styles.rowBetween, { paddingVertical: 5 }]}>
                  <Text style={{ fontSize: 13, color: t.textSecondary }}>{l}</Text>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary }}>{v}</Text>
                </View>
              ))}
              <View style={[styles.rowBetween, { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 10, marginTop: 6 }]}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }}>To pay</Text>
                <Text style={{ fontSize: 20, fontWeight: '800', color: t.textPrimary }}>{inr(payable)}</Text>
              </View>
            </View>
            <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 10 }}>
              {payable > 0 ? 'You pay securely on the payment page (Razorpay or Cashfree). The amount is set by the server.' : 'No payment is due — the change is applied straight away.'}
            </Text>
            <TouchableOpacity onPress={confirm} disabled={paying} style={[styles.primaryBtn, { backgroundColor: t.brand, marginTop: 14, opacity: paying ? 0.6 : 1 }]}>
              {paying ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{payable > 0 ? `Pay ${inr(payable)}` : 'Confirm'}</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  over: { fontSize: 10, fontWeight: '700', color: '#94a3b8', letterSpacing: 0.3 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, justifyContent: 'center' },
  chipSm: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1 },
  ghostBtn: { height: 34, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, justifyContent: 'center' },
  primaryBtn: { height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: 'rgba(2,6,23,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingTop: 10, paddingBottom: 28 },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 10 },
  closeBtn: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  box: { borderRadius: 14, borderWidth: 1, padding: 14, marginTop: 14 },
});
