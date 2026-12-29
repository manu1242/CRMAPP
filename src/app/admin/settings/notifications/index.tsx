import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, RefreshControl, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import Toast from 'react-native-toast-message';
import { AlertCircle, CheckCircle2, ExternalLink, RefreshCw, Send } from 'lucide-react-native';
import ScreenHeader from '../../../../admin/components/ScreenHeader';
import { useTheme } from '../../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../../theme/adminTheme';
import { apiClient } from '../../../../api/apiClient';
import { API_ENDPOINTS } from '../../../../api/endpoints';
import { useBottomNavSpacing } from '../../../../hooks/useBottomNavSpacing';
import { DeviceNotificationService, PushDeviceStatus } from '../../../../Services/DeviceNotificationService';
import { NotificationService, PushDiagnostics } from '../../../../Services/NotificationService';
import { pushHealth } from '../../../../utils/pushHealth';
import { formatDateValue, formatTimeValue, nowInCrm } from '../../../../utils/crmDateTime';

const PERMISSION_TEXT = { granted: 'Allowed', denied: 'Blocked', undetermined: 'Not asked yet', unavailable: 'Not available' };

function formatMoment(iso?: string | null): string {
  const ms = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(ms)) return 'Never';
  const at = nowInCrm(ms);
  return `${formatDateValue(at.date)}, ${formatTimeValue(at.time)}`;
}

type SoundPreference = { data?: { notificationSoundEnabled?: boolean } };

async function loadStatus() {
  const [status, tokens] = await Promise.all([
    DeviceNotificationService.getDeviceStatus(),
    DeviceNotificationService.getTokensForDiagnostics(),
  ]);
  const known = await NotificationService.getPushDiagnostics(tokens.expo, tokens.native).catch(() => null);
  return { status, known };
}

export default function NotificationSettingsScreen() {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const [device, setDevice] = useState<PushDeviceStatus | null>(null);
  const [server, setServer] = useState<PushDiagnostics | null>(null);
  const [busy, setBusy] = useState<'check' | 'register' | 'test' | null>('check');

  // The user's own web CRM setting; null while unknown or when the server is older and doesn't have it
  const [webSound, setWebSound] = useState<boolean | null>(null);
  const [savingSound, setSavingSound] = useState(false);

  useEffect(() => {
    let current = true;
    apiClient.get<SoundPreference>(API_ENDPOINTS.PROFILE_API.UI_PREFERENCES)
      .then((res) => {
        if (current && typeof res?.data?.notificationSoundEnabled === 'boolean') setWebSound(res.data.notificationSoundEnabled);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);

  const changeWebSound = async (enabled: boolean) => {
    setWebSound(enabled);
    setSavingSound(true);
    try {
      await apiClient.put(API_ENDPOINTS.PROFILE_API.UI_PREFERENCES, { notificationSoundEnabled: enabled });
    } catch (err: any) {
      setWebSound(!enabled);
      Toast.show({ type: 'error', text1: 'Couldn’t save the setting', text2: err?.response?.data?.message || 'Check your connection and try again.' });
    } finally {
      setSavingSound(false);
    }
  };

  const check = useCallback(async () => {
    const { status, known } = await loadStatus();
    setDevice(status);
    setServer(known);
  }, []);

  const run = useCallback(async (kind: 'check' | 'register' | 'test', work: () => Promise<void>) => {
    setBusy(kind);
    try {
      await work();
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'That didn’t work', text2: err?.response?.data?.message || 'Check your connection and try again.' });
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    loadStatus()
      .then(({ status, known }) => {
        setDevice(status);
        setServer(known);
      })
      .catch(() => Toast.show({ type: 'error', text1: 'Couldn’t check notifications', text2: 'Pull down to try again.' }))
      .finally(() => setBusy(null));
    // Coming back from the phone's settings
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check().catch(() => {});
    });
    return () => sub.remove();
  }, [check]);

  const register = () => run('register', async () => {
    await DeviceNotificationService.init();
    await check();
  });

  const sendTest = () => run('test', async () => {
    const res = await NotificationService.sendTestNotification();
    const sent = Boolean(res?.data?.deviceRegistered);
    Toast.show({
      type: sent ? 'success' : 'info',
      text1: sent ? 'Test sent' : 'No phone registered',
      text2: sent ? 'It should appear within a minute.' : 'Register this phone first.',
    });
  });

  const openSettings = () => DeviceNotificationService.openSystemSettings().catch(() =>
    Toast.show({ type: 'error', text1: 'Couldn’t open settings', text2: 'Open your phone’s settings and find this app under Notifications.' }));

  const health = device && pushHealth({ ...device, hasToken: device.hasExpoToken || device.hasNativeToken, server });
  const fix = health && {
    allow: { label: 'Allow notifications', run: register },
    settings: { label: 'Open phone settings', run: openSettings },
    register: { label: 'Register this phone', run: register },
    retry: { label: 'Try again', run: () => run('check', check) },
    none: null,
  }[health.action];

  const row = (label: string, value: string, good?: boolean) => (
    <View key={label} style={[styles.row, { borderTopColor: t.border }]}>
      <Text style={{ flex: 1, fontSize: 14, color: t.textSecondary }}>{label}</Text>
      <Text style={{ flexShrink: 1, fontSize: 14, fontWeight: '600', textAlign: 'right', color: good === false ? '#dc2626' : t.textPrimary }}>{value}</Text>
    </View>
  );

  const action = (label: string, Icon: typeof Send, onPress: () => void, loading = false) => (
    <TouchableOpacity
      key={label} onPress={onPress} disabled={busy !== null} accessibilityRole="button"
      style={[styles.action, { borderTopColor: t.border, opacity: busy !== null && !loading ? 0.5 : 1 }]}
    >
      <Icon size={18} color={t.textSecondary} />
      <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: t.textPrimary }}>{label}</Text>
      {loading ? <ActivityIndicator size="small" color={t.textSecondary} /> : null}
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ScreenHeader title="Notification settings" />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: bottomSpacing + 16, gap: 16 }}
        refreshControl={<RefreshControl refreshing={busy === 'check' && !!device} onRefresh={() => run('check', check)} tintColor={t.textSecondary} />}
      >
        {!device || !health ? (
          <ActivityIndicator size="large" color={t.textSecondary} style={{ marginTop: 48 }} />
        ) : (
          <>
            <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border, padding: 16 }]}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                {health.ok ? <CheckCircle2 size={22} color={t.brand} /> : <AlertCircle size={22} color="#d97706" />}
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontWeight: '700', color: t.textPrimary }}>{health.title}</Text>
                  <Text style={{ fontSize: 13, lineHeight: 19, marginTop: 4, color: t.textSecondary }}>{health.message}</Text>
                </View>
              </View>
              {fix ? (
                <TouchableOpacity onPress={fix.run} disabled={busy !== null} accessibilityRole="button" style={[styles.primary, { backgroundColor: t.brand, opacity: busy ? 0.6 : 1 }]}>
                  {busy ? <ActivityIndicator size="small" color="#fff" /> : <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>{fix.label}</Text>}
                </TouchableOpacity>
              ) : null}
            </View>

            <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}>
              <Text style={[styles.heading, { color: t.textPrimary }]}>This phone</Text>
              {row('Permission', PERMISSION_TEXT[device.permission], device.permission === 'granted')}
              {device.channels.map((channel) => row(channel.name, channel.enabled ? 'On' : 'Off', channel.enabled))}
              {row('Registered with the CRM', server ? (server.thisDeviceRegistered ? 'Yes' : 'No') : 'Couldn’t check', server?.thisDeviceRegistered)}
              {Platform.OS === 'android' && server
                ? row('Direct delivery (Firebase)', server.nativeRegistered ? 'Ready' : 'Not ready', server.nativeRegistered) : null}
              {server ? row('Backup delivery (Expo)', server.expoRegistered ? 'Ready' : 'Not ready', server.expoRegistered) : null}
              {row('Last registered', formatMoment(server?.lastRegisteredAtUtc ?? device.lastRegisteredAt))}
              {server?.otherDeviceCount ? row('Your other devices', String(server.otherDeviceCount)) : null}
            </View>

            <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}>
              <Text style={[styles.heading, { color: t.textPrimary }]}>Actions</Text>
              {action('Send a test notification', Send, sendTest, busy === 'test')}
              {action('Register this phone again', RefreshCw, register, busy === 'register')}
              {action('Open phone notification settings', ExternalLink, openSettings)}
            </View>
          </>
        )}
        {webSound !== null ? (
          <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, backgroundColor: t.cardBg, borderColor: t.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: t.textPrimary }}>Sound in the web CRM</Text>
              <Text style={{ fontSize: 13, lineHeight: 19, marginTop: 2, color: t.textSecondary }}>Plays when a notification arrives in your browser. This phone’s sound is set in its own settings.</Text>
            </View>
            <Switch value={webSound} disabled={savingSound} onValueChange={changeWebSound} accessibilityLabel="Sound in the web CRM" trackColor={{ true: t.brand }} />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  heading: { fontSize: 15, fontWeight: '700', paddingHorizontal: 16, paddingVertical: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingVertical: 13, borderTopWidth: StyleSheet.hairlineWidth },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 50, borderTopWidth: StyleSheet.hairlineWidth },
  primary: { height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
});
