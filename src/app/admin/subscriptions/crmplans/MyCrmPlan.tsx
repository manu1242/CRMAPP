import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl, Modal, Pressable, Alert, StyleSheet, Linking } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import Toast from 'react-native-toast-message';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { X, Check, ShieldAlert, FileText, CalendarClock, RefreshCw } from 'lucide-react-native';
import { useTheme } from '../../../../contexts/ThemeContext';
import { getAdminTheme, AdminThemeTokens } from '../../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../../hooks/useBottomNavSpacing';
import { useAuthStore } from '../../../../auth/store/authStore';
import { useRouter } from 'expo-router';
import ScreenHeader from '../../../../admin/components/ScreenHeader';
import { subscriptionService, SaasPlanOption, SaasUpgradeType } from '../../../../admin/services/subscriptionService';
import { getApiUrl } from '../../../../api/remoteConfig';
import { PLAN_PURCHASES_ENABLED } from '../../../../config/billing';

const inr = (n?: number | null) => `₹${Math.round(Number(n ?? 0)).toLocaleString('en-IN')}`;
const limit = (n?: number) => (n === -1 ? 'Unlimited' : String(n ?? 0));
const errText = (e: any, fb: string) => e?.response?.data?.message || e?.message || fb;

// Billing options per plan (web My Plan: recurring monthly / annual, fixed-term upfront / annual instalments)
function cycleOptions(p: SaasPlanOption): { value: string; label: string; price: number }[] {
  if (p.isFixedTerm) {
    const years = p.fixedTermYears || 5;
    return [
      ...(p.fixedTermUpfrontPrice ? [{ value: 'fixed-upfront', label: `Upfront · ${years} yrs`, price: p.fixedTermUpfrontPrice }] : []),
      ...(p.fixedTermAnnualInstallmentPrice ? [{ value: 'fixed-annual', label: 'Annual instalment', price: p.fixedTermAnnualInstallmentPrice }] : []),
    ];
  }
  return [
    ...(p.monthlyPrice > 0 ? [{ value: 'monthly', label: 'Monthly', price: p.monthlyPrice }] : []),
    ...(p.yearlyPrice > 0 ? [{ value: 'annual', label: 'Annual', price: p.yearlyPrice }] : []),
  ];
}

function UsageRow({ label, used, max, t }: { label: string; used: number; max: number; t: AdminThemeTokens }) {
  const pct = max > 0 ? Math.min(100, (used / max) * 100) : 0;
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.rowBetween}>
        <Text style={{ fontSize: 13, color: t.textSecondary }}>{label}</Text>
        <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary }}>
          {used} / {limit(max)}
        </Text>
      </View>
      {max > 0 && (
        <View style={{ height: 6, borderRadius: 3, backgroundColor: t.inputBg, overflow: 'hidden' }}>
          <View style={{ width: `${pct}%`, height: 6, borderRadius: 3, backgroundColor: pct >= 90 ? '#ef4444' : t.textPrimary }} />
        </View>
      )}
    </View>
  );
}

type Calc = { plan: SaasPlanOption; billingCycle: string; upgradeType: SaasUpgradeType; data: any };

export default function MyCrmPlan() {
  const router = useRouter();
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['saasPlan', user?.tenantId],
    queryFn: () => subscriptionService.getSaasPlan().then((r) => r.data),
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
  // Older server (new plan API not deployed yet): show the plan, no plan actions
  const canChange = PLAN_PURCHASES_ENABLED && !data?.legacy;
  const scheduled = data?.scheduledSubscription ?? null;
  const usage = data?.usage;
  const plans = data?.availablePlans ?? [];

  const refreshAll = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['saasPlan'] });
    qc.invalidateQueries({ queryKey: ['myCrmPlan'] });
  }, [qc]);

  const cycleFor = (p: SaasPlanOption) => cycles[p.planId] ?? cycleOptions(p)[0]?.value ?? 'monthly';

  // Web CalculateUpgrade → confirmation sheet with the server's numbers
  const openCalc = async (p: SaasPlanOption) => {
    const billingCycle = cycleFor(p);
    setBusyPlan(p.planId);
    try {
      const res = await subscriptionService.calculateSaasUpgrade({ newPlanId: p.planId, billingCycle, upgradeType });
      if (res?.success && res.calculation) setCalc({ plan: p, billingCycle, upgradeType, data: res.calculation });
      else Toast.show({ type: 'error', text1: 'Not available', text2: res?.message || 'This plan change could not be calculated.' });
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Calculation failed', text2: errText(e, 'Please try again.') });
    } finally {
      setBusyPlan(null);
    }
  };

  // Web CreatePaymentLink → hosted pay page (Razorpay / Cashfree chosen there, verified by the server)
  const proceed = async () => {
    if (!calc) return;
    setPaying(true);
    try {
      const res = await subscriptionService.createSaasPaymentLink({
        newPlanId: calc.plan.planId,
        billingCycle: calc.billingCycle,
        upgradeType: calc.upgradeType,
      });
      if (res?.isFreeUpgrade) {
        Toast.show({ type: 'success', text1: 'Plan updated', text2: res.message || `You are now on ${calc.plan.planName}.` });
        setCalc(null);
        refreshAll();
        return;
      }
      const link = res?.paymentLink;
      if (!res?.success || !link) {
        Toast.show({ type: 'error', text1: 'Payment link failed', text2: res?.message || 'Unable to start the payment.' });
        return;
      }
      setCalc(null);
      await WebBrowser.openBrowserAsync(link);
      // Back from the payment page — reload the plan (the server records the payment)
      refreshAll();
      Toast.show({ type: 'info', text1: 'Checking payment', text2: 'Your plan refreshes once the payment is confirmed.' });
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
      refreshAll();
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Failed', text2: errText(e, 'Please try again.') });
    } finally {
      setWorking(false);
    }
  };

  const toggleAutoRenew = () => {
    if (!sub) return;
    if (sub.autoRenew) {
      Alert.alert('Turn off auto-renew?', 'Your plan stays active until it ends but will not renew automatically.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Turn off', style: 'destructive', onPress: () => runAction(() => subscriptionService.disableSaasAutoRenew(), 'Auto-renew turned off') },
      ]);
    } else {
      // Enabling needs the payment provider's mandate checkout — done on the web My Plan page
      Alert.alert('Turn on auto-renew', 'Auto-renew is set up with your payment provider on the web. Open My CRM Plan on the web to authorise it.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open web', onPress: () => Linking.openURL(`${getApiUrl().replace(/\/+$/, '')}/SaasSubscription/MyPlan`) },
      ]);
    }
  };

  const cancelPlan = () =>
    Alert.alert('Cancel current plan?', 'Your current plan will be cancelled as on the web (any eligible refund is processed by the team).', [
      { text: 'Keep plan', style: 'cancel' },
      { text: 'Cancel plan', style: 'destructive', onPress: () => runAction(() => subscriptionService.cancelSaasPlan(), 'Plan cancelled') },
    ]);

  const cancelScheduled = () =>
    scheduled &&
    Alert.alert('Cancel scheduled plan?', `${scheduled.planName} was scheduled to start on ${scheduled.formattedStartDate}.`, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Cancel it', style: 'destructive', onPress: () => runAction(() => subscriptionService.cancelScheduledSaasPlan(scheduled.subscriptionId), 'Scheduled plan cancelled') },
    ]);

  const autoRenewLabel = useMemo(() => {
    if (!sub) return '';
    const st = (sub.autoRenewStatus || '').toLowerCase();
    if (st === 'pending') return 'Auto-renew pending authorisation';
    if (st === 'pastdue') return 'Auto-renew payment past due';
    return sub.autoRenew ? `Auto-renew on${sub.autoRenewProvider ? ` (${sub.autoRenewProvider})` : ''}` : 'Auto-renew off';
  }, [sub]);

  const c = calc?.data ?? {};
  const payable = calc ? (calc.upgradeType === 'existing' ? 0 : c.adjustedAmount ?? c.newAmount ?? 0) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ScreenHeader
        title="My CRM Plan"
        subtitle={sub ? `${sub.planName} · ${sub.status}` : 'Company plan & usage'}
        menu={[
          { key: 'tx', label: 'CRM transactions', icon: FileText, onPress: () => router.push('/admin/subscriptions/crmtransactions' as any) },
          // Store builds: only turning auto-renew OFF (no link out to set up payments)
          ...(sub && !sub.isTrial && !data?.legacy && (PLAN_PURCHASES_ENABLED || sub.autoRenew) ? [{ key: 'renew', label: sub.autoRenew ? 'Turn off auto-renew' : 'Turn on auto-renew', icon: RefreshCw, onPress: toggleAutoRenew }] : []),
          ...(sub && !sub.isTrial && !data?.legacy ? [{ key: 'cancel', label: 'Cancel current plan', icon: X, onPress: cancelPlan }] : []),
        ]}
      />

      {isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={t.brand} />
        </View>
      ) : isError ? (
        <View style={[styles.empty, { backgroundColor: t.cardBg, borderColor: t.border, margin: 16 }]}>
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
          {/* Current plan */}
          <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}>
            {sub ? (
              <>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: t.textMuted, letterSpacing: 0.4 }}>CURRENT PLAN</Text>
                    <Text style={{ fontSize: 22, fontWeight: '800', color: t.textPrimary, marginTop: 2 }}>{sub.planName}</Text>
                    <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>
                      {sub.isFixedTerm ? `Fixed term${sub.fixedTermEndDate ? ` · contract ends ${sub.fixedTermEndDate}` : ''}` : sub.billingCycle} · {inr(data?.amountPaid ?? sub.amount)}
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
                    { l: 'CREDIT LEFT', v: data?.remainingValue != null ? inr(data.remainingValue) : '—' },
                  ].map((s) => (
                    <View key={s.l} style={{ flex: 1 }}>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: t.textMuted, letterSpacing: 0.3 }}>{s.l}</Text>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary, marginTop: 3 }} numberOfLines={1}>{s.v}</Text>
                    </View>
                  ))}
                </View>
                {!sub.isTrial && (
                  <Text style={{ fontSize: 12, color: sub.autoRenewStatus === 'PastDue' ? '#ef4444' : t.textSecondary, marginTop: 10 }}>{autoRenewLabel}</Text>
                )}
              </>
            ) : (
              <View style={{ alignItems: 'center', gap: 6, paddingVertical: 8 }}>
                <ShieldAlert size={26} color={t.textMuted} />
                <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>No active plan</Text>
                <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center' }}>
                  {data?.lastExpiredSubscription ? `${data.lastExpiredSubscription.planName} ended on ${data.lastExpiredSubscription.formattedEndDate}. ` : ''}
                  Choose a plan below to continue.
                </Text>
              </View>
            )}
            {(data?.cancelledWithPendingRefund ?? 0) > 0 && (
              <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 10 }}>A refund for a cancelled plan is being processed.</Text>
            )}
          </View>

          {/* Scheduled plan */}
          {scheduled && (
            <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
              <CalendarClock size={20} color={t.textPrimary} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }}>{scheduled.planName} scheduled</Text>
                <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>
                  Starts {scheduled.formattedStartDate} · {scheduled.billingCycle}
                </Text>
              </View>
              <TouchableOpacity onPress={cancelScheduled} style={[styles.ghostBtn, { borderColor: t.border }]} disabled={working}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#ef4444' }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Usage (web: agents, partners when allowed, leads this month) */}
          {sub && usage && (
            <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border, gap: 14 }]}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: t.textMuted, letterSpacing: 0.4 }}>USAGE</Text>
              <UsageRow label="Agents" used={usage.agentsUsed} max={usage.maxAgents} t={t} />
              {usage.maxPartners !== 0 && usage.partnersUsed > 0 && <UsageRow label="Partners" used={usage.partnersUsed} max={usage.maxPartners} t={t} />}
              <UsageRow label="Leads this month" used={usage.leadsUsedThisMonth} max={usage.maxLeadsPerMonth} t={t} />
            </View>
          )}

          {/* Change plan */}
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>Plans</Text>
            {working && <ActivityIndicator size="small" color={t.textMuted} />}
          </View>
          {!canChange && (
            <Text style={{ fontSize: 12, color: t.textSecondary }}>Plan changes aren't available in the app.</Text>
          )}
          {canChange && sub && !sub.isTrial && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {([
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
          )}

          {plans.length === 0 ? (
            <Text style={{ fontSize: 12, color: t.textSecondary }}>No plans are available for your company right now.</Text>
          ) : (
            plans.map((p) => {
              const opts = cycleOptions(p);
              const sel = cycleFor(p);
              const price = opts.find((o) => o.value === sel)?.price ?? 0;
              const isCurrentChoice = p.isCurrentPlan && sub && (p.isFixedTerm || sel.toLowerCase() === (sub.billingCycle || '').toLowerCase());
              return (
                <View key={p.planId} style={[styles.card, { backgroundColor: t.cardBg, borderColor: p.isCurrentPlan ? t.textPrimary : t.border }]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 16, fontWeight: '800', color: t.textPrimary }}>{p.planName}</Text>
                      <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>
                        {limit(p.maxAgents)} agents · {limit(p.maxLeadsPerMonth)} leads/mo{p.maxPartners !== 0 ? ` · ${limit(p.maxPartners)} partners` : ''}
                      </Text>
                    </View>
                    {(p.isCurrentPlan || p.isScheduledPlan) && (
                      <View style={[styles.pill, { backgroundColor: t.inputBg }]}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: t.textPrimary }}>{p.isCurrentPlan ? 'Current' : 'Scheduled'}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={{ fontSize: 22, fontWeight: '800', color: t.textPrimary, marginTop: 10 }}>{inr(price)}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                    {opts.map((o) => {
                      const on = sel === o.value;
                      return (
                        <TouchableOpacity key={o.value} onPress={() => setCycles((prev) => ({ ...prev, [p.planId]: o.value }))} style={[styles.chipSm, { borderColor: on ? t.textPrimary : t.border, backgroundColor: on ? t.inputBg : 'transparent' }]}>
                          {on && <Check size={12} color={t.textPrimary} />}
                          <Text style={{ fontSize: 12, fontWeight: '600', color: t.textPrimary }}>{o.label}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  {canChange && (
                  <TouchableOpacity
                    disabled={!!isCurrentChoice || busyPlan === p.planId || opts.length === 0}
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
            })
          )}
        </ScrollView>
      )}

      {/* Confirmation (web CalculateUpgrade numbers) */}
      <Modal visible={!!calc} transparent animationType="slide" onRequestClose={() => setCalc(null)}>
        <View style={styles.overlay}>
          <Pressable style={{ flex: 1 }} onPress={() => setCalc(null)} />
          <View style={[styles.sheet, { backgroundColor: t.cardBg }]}>
            <View style={[styles.handle, { backgroundColor: t.border }]} />
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: t.textPrimary }}>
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
                ...(c.rewardPoints ? [['Reward points', `-${inr(c.rewardPoints)}`]] : []),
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
              {payable > 0 ? 'You will pay securely on the payment page (Razorpay or Cashfree). Your plan updates once the payment is confirmed.' : 'No payment is due — the plan is applied straight away.'}
            </Text>
            <TouchableOpacity onPress={proceed} disabled={paying} style={[styles.primaryBtn, { backgroundColor: t.brand, marginTop: 14, opacity: paying ? 0.6 : 1 }]}>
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
  card: { borderRadius: 16, borderWidth: 1, padding: 14 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, justifyContent: 'center' },
  chipSm: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1 },
  ghostBtn: { height: 34, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, justifyContent: 'center' },
  primaryBtn: { height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  empty: { borderRadius: 16, borderWidth: 1, padding: 24, alignItems: 'center', gap: 6 },
  overlay: { flex: 1, backgroundColor: 'rgba(2,6,23,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingTop: 10, paddingBottom: 28 },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 10 },
  closeBtn: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  box: { borderRadius: 14, borderWidth: 1, padding: 14, marginTop: 14 },
});
