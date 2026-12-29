import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Switch, RefreshControl, StyleSheet } from 'react-native';
import Toast from 'react-native-toast-message';
import { ShieldCheck, ShieldAlert } from 'lucide-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { getAdminTheme } from '../../theme/adminTheme';
import { useBottomNavSpacing } from '../../hooks/useBottomNavSpacing';
import ScreenHeader from './ScreenHeader';
import { paymentGatewaySettingsService, PaymentGatewaySettings } from '../services/PaymentGatewaySettingsService';
import PasswordInput from '../../auth/components/PasswordInput';

type Gateway = 'Razorpay' | 'Cashfree';
const LABELS: Record<Gateway, { id: string; secret: string; idHint: string }> = {
  Razorpay: { id: 'Key ID', secret: 'Key Secret', idHint: 'rzp_live_...' },
  Cashfree: { id: 'App ID', secret: 'Secret Key', idHint: 'Cashfree App ID' },
};

/**
 * Web Financial → Payment Gateways: Razorpay / Cashfree. Saved secrets are never shown (the API only says whether one
 * is configured); leaving a secret blank keeps the saved one. Editing needs Financial/PaymentGateways Edit.
 */
export default function AdminPaymentConfigContent() {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();

  const [tab, setTab] = useState<Gateway>('Razorpay');
  const [saved, setSaved] = useState<PaymentGatewaySettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [keyId, setKeyId] = useState('');
  const [keySecret, setKeySecret] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [isActive, setIsActive] = useState(false);

  const load = async (gateway: Gateway, refresh = false) => {
    refresh ? setRefreshing(true) : setLoading(true);
    try {
      const res = await paymentGatewaySettingsService.getSettings(gateway);
      const raw: any = res?.data;
      // Older server (before the secret-hiding update) returns keySecret instead of hasSecret / canEdit
      const d: PaymentGatewaySettings | null = raw
        ? {
            gatewayName: raw.gatewayName ?? gateway,
            keyId: raw.keyId ?? '',
            isActive: !!raw.isActive,
            hasSecret: raw.hasSecret ?? !!raw.keySecret,
            hasWebhookSecret: raw.hasWebhookSecret ?? !!raw.webhookSecret,
            isConfigured: raw.isConfigured ?? (!!raw.keyId && !!(raw.hasSecret ?? raw.keySecret)),
            updatedOn: raw.updatedOn ?? null,
            canEdit: raw.canEdit ?? true, // older server: the API's own permission check still applies on save
          }
        : null;
      setSaved(d);
      setKeyId(d?.keyId ?? '');
      setIsActive(!!d?.isActive);
      setKeySecret('');
      setWebhookSecret('');
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Could not load settings', text2: e?.response?.data?.message || e?.message });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load(tab);
  }, [tab]);

  const canEdit = saved?.canEdit ?? false;
  const labels = LABELS[tab];

  const save = async () => {
    if (!keyId.trim()) {
      Toast.show({ type: 'error', text1: `${labels.id} is required` });
      return;
    }
    if (!saved?.hasSecret && !keySecret.trim()) {
      Toast.show({ type: 'error', text1: `${labels.secret} is required for the first setup` });
      return;
    }
    setSaving(true);
    try {
      const res = await paymentGatewaySettingsService.saveSettings(tab, {
        keyId: keyId.trim(),
        keySecret: keySecret.trim() || undefined,
        webhookSecret: webhookSecret.trim() || undefined,
        isActive,
      });
      Toast.show({ type: res?.success === false ? 'error' : 'success', text1: res?.message || 'Saved' });
      if (res?.data) setSaved({ ...res.data, canEdit: true });
      setKeySecret('');
      setWebhookSecret('');
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Save failed', text2: e?.response?.data?.message || e?.message });
    } finally {
      setSaving(false);
    }
  };

  const secretRow = [styles.input, { borderColor: t.border, backgroundColor: t.inputBg, opacity: canEdit ? 1 : 0.6 }];
  const input = (props: React.ComponentProps<typeof TextInput>) => (
    <TextInput
      placeholderTextColor={t.textMuted}
      autoCapitalize="none"
      autoCorrect={false}
      editable={canEdit}
      {...props}
      style={[styles.input, { color: t.textPrimary, borderColor: t.border, backgroundColor: t.inputBg, opacity: canEdit ? 1 : 0.6 }, props.style]}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ScreenHeader title="Payment Gateways" subtitle="Collect payments with Razorpay or Cashfree" />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpacing + 24, gap: 12 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(tab, true)} colors={[t.brand]} tintColor={t.brand} />}
      >
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['Razorpay', 'Cashfree'] as Gateway[]).map((g) => {
            const on = tab === g;
            return (
              <TouchableOpacity key={g} onPress={() => setTab(g)} style={[styles.tab, { borderColor: on ? t.textPrimary : t.border, backgroundColor: on ? t.textPrimary : t.cardBg }]}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: on ? t.primaryBg : t.textPrimary }}>{g}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={t.brand} />
        ) : (
          <>
            {/* Status */}
            <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
              {saved?.isConfigured ? <ShieldCheck size={22} color={t.textPrimary} /> : <ShieldAlert size={22} color={t.textMuted} />}
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>{saved?.isConfigured ? `${tab} configured` : `${tab} not set up`}</Text>
                <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>
                  {saved?.isConfigured ? (saved.isActive ? 'Active — used to collect payments' : 'Saved but inactive') : `Add your ${labels.id} and ${labels.secret} to start.`}
                </Text>
              </View>
              <View style={[styles.pill, { backgroundColor: t.inputBg }]}>
                <View style={[styles.dot, { backgroundColor: saved?.isActive ? '#10b981' : t.textMuted }]} />
                <Text style={{ fontSize: 11, fontWeight: '700', color: t.textPrimary }}>{saved?.isActive ? 'Active' : 'Inactive'}</Text>
              </View>
            </View>

            {/* Form */}
            <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border, gap: 14 }]}>
              <View style={{ gap: 6 }}>
                <Text style={[styles.label, { color: t.textSecondary }]}>{labels.id.toUpperCase()}</Text>
                {input({ value: keyId, onChangeText: setKeyId, placeholder: labels.idHint })}
              </View>
              <View style={{ gap: 6 }}>
                <Text style={[styles.label, { color: t.textSecondary }]}>{labels.secret.toUpperCase()}</Text>
                <PasswordInput
                  value={keySecret}
                  onChangeText={setKeySecret}
                  subject="key secret"
                  editable={canEdit}
                  placeholder={saved?.hasSecret ? 'Configured — leave blank to keep' : `Enter ${labels.secret}`}
                  containerStyle={secretRow}
                  style={{ fontSize: 14 }}
                />
              </View>
              <View style={{ gap: 6 }}>
                <Text style={[styles.label, { color: t.textSecondary }]}>WEBHOOK SECRET (OPTIONAL)</Text>
                <PasswordInput
                  value={webhookSecret}
                  onChangeText={setWebhookSecret}
                  subject="webhook secret"
                  editable={canEdit}
                  placeholder={saved?.hasWebhookSecret ? 'Configured — leave blank to keep' : 'Optional webhook secret'}
                  containerStyle={secretRow}
                  style={{ fontSize: 14 }}
                />
              </View>
              <View style={[styles.rowBetween, { paddingTop: 2 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }}>Active</Text>
                  <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>Use {tab} to collect payments</Text>
                </View>
                <Switch value={isActive} onValueChange={setIsActive} disabled={!canEdit} trackColor={{ false: t.border, true: t.brand }} thumbColor="#ffffff" />
              </View>

              {canEdit ? (
                <TouchableOpacity onPress={save} disabled={saving} style={[styles.primaryBtn, { backgroundColor: t.brand, opacity: saving ? 0.6 : 1 }]}>
                  {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Save {tab} settings</Text>}
                </TouchableOpacity>
              ) : (
                <Text style={{ fontSize: 12, color: t.textSecondary }}>You can view these settings. Changes need the Payment Gateways edit permission.</Text>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tab: { flex: 1, height: 42, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 16, borderWidth: 1, padding: 14 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  input: { height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 14 },
  primaryBtn: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
