import React, { memo, useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Switch,
  Modal,
  Alert,
  Share,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import Toast from 'react-native-toast-message';
import {
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Trash2,
  Building,
  Key,
  Phone,
  Tag,
  Home,
  Grid,
  Globe,
  X,
  Link,
  Users,
  Factory,
  Handshake,
  Building2,
  ShieldAlert,
  Plug,
  ChevronRight,
  CircleCheck,
  Info,
  SearchX,
} from 'lucide-react-native';
import PasswordInput from '../../../auth/components/PasswordInput';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme, AdminThemeTokens } from '../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { IntegrationItem } from '../../../admin/models/IntegrationTypes';
import {
  useIntegrationsQuery,
  useSaveIntegrationMutation,
  useToggleIntegrationMutation,
  useSyncIntegrationMutation,
  useSyncAllMutation,
  useClearTestLeadsMutation,
} from '../../../admin/hooks/useIntegrations';
import { usePermissions } from '../../../authorization/hooks/usePermission';
import ScreenHeader from '../../../admin/components/ScreenHeader';

const DANGER = '#ef4444';
const AMBER = '#f59e0b';

type StatusFilter = 'all' | 'active' | 'paused' | 'notset';
const STATUS_FILTERS: { label: string; value: StatusFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Active', value: 'active' },
  { label: 'Paused', value: 'paused' },
  { label: 'Not connected', value: 'notset' },
];

/** Common polling choices; any other value can still be typed. */
const POLL_PRESETS = [5, 15, 30, 60];

const errMsg = (e: any, fallback: string) => e?.response?.data?.message || e?.message || fallback;

const formatSync = (iso?: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
};

const statusOf = (item: IntegrationItem) =>
  item.isEnabled ? 'active' : item.isConfigured ? 'paused' : 'notset';

/* ── Platform icon ─────────────────────────────────────────────────── */

function PlatformIcon({ icon, color, size = 20 }: { icon: string; color: string; size?: number }) {
  const letter = icon === 'facebook' ? 'f' : icon === 'google' ? 'G' : null;
  if (letter) return <Text style={{ color, fontSize: size, fontWeight: '900', lineHeight: size + 4 }}>{letter}</Text>;
  const p = { size, color };
  switch (icon) {
    case 'building': return <Building2 {...p} />;
    case 'home': return <Home {...p} />;
    case 'grid': return <Grid {...p} />;
    case 'phone': return <Phone {...p} />;
    case 'factory': return <Factory {...p} />;
    case 'handshake': return <Handshake {...p} />;
    case 'city': return <Building {...p} />;
    case 'key': return <Key {...p} />;
    case 'tag': return <Tag {...p} />;
    default: return <Globe {...p} />;
  }
}

/* ── Platform card ─────────────────────────────────────────────────── */

type CardProps = {
  item: IntegrationItem;
  t: AdminThemeTokens;
  busy: string | null;
  onToggle: (item: IntegrationItem, value: boolean) => void;
  onConfigure: (item: IntegrationItem) => void;
  onSync: (item: IntegrationItem) => void;
  /** Web parity: configure / toggle / sync need the "Lead Integrations" Edit permission */
  canManage: boolean;
};

const PlatformCard = memo(function PlatformCard({ item, t, busy, onToggle, onConfigure, onSync, canManage }: CardProps) {
  const lastSync = formatSync(item.lastSyncedAt);
  const syncing = busy === `sync:${item.platform}`;
  const status = statusOf(item);
  const statusUi =
    status === 'active'
      ? { label: 'Active', color: t.brand }
      : status === 'paused'
      ? { label: 'Paused', color: AMBER }
      : { label: 'Not connected', color: t.textMuted };

  return (
    <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <View style={styles.cardTop}>
        <View style={[styles.iconTile, { backgroundColor: `${item.color}17` }]}>
          <PlatformIcon icon={item.icon} color={item.color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardTitle, { color: t.textPrimary }]} numberOfLines={1}>
            {item.displayName}
          </Text>
          <View style={[styles.rowCenter, { gap: 6, marginTop: 3 }]}>
            <View style={[styles.dot, { backgroundColor: statusUi.color }]} />
            <Text style={{ fontSize: 12, fontWeight: '600', color: statusUi.color }}>{statusUi.label}</Text>
            {lastSync && status === 'active' ? (
              <Text style={{ fontSize: 12, color: t.textMuted }} numberOfLines={1}>
                · Synced {lastSync}
              </Text>
            ) : null}
          </View>
        </View>
        {item.isConfigured ? (
          <Switch
            value={item.isEnabled}
            disabled={!canManage}
            onValueChange={(v) => { if (canManage) onToggle(item, v); }}
            trackColor={{ false: t.border, true: t.brand }}
            thumbColor="#ffffff"
            ios_backgroundColor={t.border}
            accessibilityLabel={`${item.isEnabled ? 'Disable' : 'Enable'} ${item.displayName}`}
          />
        ) : null}
      </View>

      <Text style={[styles.cardDesc, { color: t.textSecondary }]} numberOfLines={2}>
        {item.description}
      </Text>

      {item.isConfigured ? (
        <View style={[styles.cardFooter, { borderTopColor: t.border }]}>
          <View style={[styles.rowCenter, { gap: 6, flex: 1 }]}>
            <Users size={14} color={t.textMuted} />
            <Text style={{ fontSize: 13, color: t.textSecondary }}>
              <Text style={{ fontWeight: '800', color: t.textPrimary }}>{item.leadsSynced.toLocaleString()}</Text> leads imported
            </Text>
          </View>
          {canManage && item.isEnabled ? (
            <TouchableOpacity
              onPress={() => onSync(item)}
              disabled={!!busy}
              style={[styles.ghostBtn, { borderColor: t.border, opacity: busy && !syncing ? 0.5 : 1 }]}
              accessibilityLabel={`Sync ${item.displayName} now`}
            >
              {syncing ? <ActivityIndicator size="small" color={t.brand} /> : <RefreshCw size={14} color={t.brand} />}
              <Text style={[styles.ghostText, { color: t.brand }]}>Sync now</Text>
            </TouchableOpacity>
          ) : null}
          {canManage && (
          <TouchableOpacity
            onPress={() => onConfigure(item)}
            style={[styles.ghostBtn, { borderColor: t.border }]}
            accessibilityLabel={`${item.displayName} settings`}
          >
            <SlidersHorizontal size={14} color={t.textPrimary} />
            <Text style={[styles.ghostText, { color: t.textPrimary }]}>Settings</Text>
          </TouchableOpacity>
          )}
        </View>
      ) : canManage ? (
        <TouchableOpacity
          onPress={() => onConfigure(item)}
          style={[styles.connectBtn, { backgroundColor: t.badgeBg }]}
          activeOpacity={0.8}
          accessibilityLabel={`Connect ${item.displayName}`}
        >
          <Plug size={15} color={t.brand} />
          <Text style={[styles.ghostText, { color: t.brand, fontSize: 14 }]}>Connect {item.displayName}</Text>
          <ChevronRight size={15} color={t.brand} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
});

/* ── Screen ────────────────────────────────────────────────────────── */

export default function LeadIntegrationsScreen() {
  const { canEdit, canDelete } = usePermissions();
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();

  const { data, isLoading, isError, error, refetch, isRefetching } = useIntegrationsQuery();
  const saveMut = useSaveIntegrationMutation();
  const toggleMut = useToggleIntegrationMutation();
  const syncMut = useSyncIntegrationMutation();
  const syncAllMut = useSyncAllMutation();
  const clearMut = useClearTestLeadsMutation();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [busy, setBusy] = useState<string | null>(null);

  // Settings sheet
  const [editing, setEditing] = useState<IntegrationItem | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [pollInterval, setPollInterval] = useState('');
  const [extraConfig, setExtraConfig] = useState('');
  const [enableOnSave, setEnableOnSave] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);

  const summary = data?.data?.summary;
  const all = useMemo(() => data?.data?.integrations ?? [], [data]);

  const counts = useMemo(
    () => ({
      all: all.length,
      active: all.filter((i) => statusOf(i) === 'active').length,
      paused: all.filter((i) => statusOf(i) === 'paused').length,
      notset: all.filter((i) => statusOf(i) === 'notset').length,
    }),
    [all]
  );

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((i) => {
      if (q && !i.displayName.toLowerCase().includes(q) && !i.description.toLowerCase().includes(q)) return false;
      return status === 'all' || statusOf(i) === status;
    });
  }, [all, search, status]);

  const notify = (res: any, okTitle: string, failTitle: string) => {
    if (res?.success) Toast.show({ type: 'success', text1: okTitle, text2: res.message });
    else Toast.show({ type: 'error', text1: failTitle, text2: res?.message || 'Something went wrong.' });
  };

  /* Settings sheet */
  const openConfig = useCallback((item: IntegrationItem, enableIntent: boolean = false) => {
    const c = item.config ?? {};
    const values: Record<string, string> = {};
    item.fields.forEach((f) => {
      values[f.key] = ((c as any)[f.key] ?? '') as string;
    });
    setForm(values);
    setPollInterval(c.pollIntervalMinutes ? String(c.pollIntervalMinutes) : '');
    setExtraConfig(c.extraConfig ?? '');
    setEnableOnSave(enableIntent || !!item.isEnabled);
    setMissing([]);
    setEditing(item);
  }, []);

  const submitConfig = () => {
    if (!editing) return;
    const missingFields = editing.fields.filter((f) => f.required && !form[f.key]?.trim());
    setMissing(missingFields.map((f) => f.key));
    if (missingFields.length) {
      Toast.show({ type: 'error', text1: 'Required fields missing', text2: missingFields.map((m) => m.label.split(' (')[0]).join(', ') });
      return;
    }
    const interval = parseInt(pollInterval, 10);
    saveMut.mutate(
      {
        platformName: editing.platform,
        ...form,
        extraConfig: extraConfig || undefined,
        pollIntervalMinutes: Number.isFinite(interval) && interval > 0 ? interval : 5,
        isEnabled: enableOnSave,
      },
      {
        onSuccess: (res) => {
          notify(res, 'Saved', 'Save failed');
          if (res?.success) setEditing(null);
        },
        onError: (e) => Toast.show({ type: 'error', text1: 'Save failed', text2: errMsg(e, 'Could not save configuration.') }),
      }
    );
  };

  /* Card actions */
  const handleToggle = useCallback(
    (item: IntegrationItem, value: boolean) => {
      if (value && !item.isConfigured) {
        openConfig(item, true); // web behaviour: configure first
        return;
      }
      toggleMut.mutate(
        { platform: item.platform, enable: value },
        {
          onSuccess: (res) => notify(res, value ? 'Enabled' : 'Paused', 'Update failed'),
          onError: (e) => Toast.show({ type: 'error', text1: 'Update failed', text2: errMsg(e, 'Could not update.') }),
        }
      );
    },
    [toggleMut, openConfig]
  );

  const handleSync = useCallback(
    (item: IntegrationItem) => {
      setBusy(`sync:${item.platform}`);
      syncMut.mutate(item.platform, {
        onSuccess: (res) => notify(res, 'Sync complete', 'Sync failed'),
        onError: (e) => Toast.show({ type: 'error', text1: 'Sync failed', text2: errMsg(e, 'Sync failed.') }),
        onSettled: () => setBusy(null),
      });
    },
    [syncMut]
  );

  const handleSyncAll = () =>
    syncAllMut.mutate(undefined, {
      onSuccess: (res) => notify(res, 'Sync complete', 'Nothing to sync'),
      onError: (e) => Toast.show({ type: 'error', text1: 'Sync failed', text2: errMsg(e, 'Sync failed.') }),
    });

  const handleClearTest = () =>
    Alert.alert('Clear all test leads?', 'All [TEST] sample leads will be deleted. Real leads are not affected.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          clearMut.mutate(undefined, {
            onSuccess: (res) => notify(res, 'Cleared', 'Clear failed'),
            onError: (e) => Toast.show({ type: 'error', text1: 'Clear failed', text2: errMsg(e, 'Could not clear.') }),
          }),
      },
    ]);

  const renderItem = useCallback(
    ({ item }: { item: IntegrationItem }) => (
      <PlatformCard item={item} t={t} busy={busy} onToggle={handleToggle} onConfigure={openConfig} onSync={handleSync} canManage={canEdit('Integrations/LeadIntegrations')} />
    ),
    [t, busy, handleToggle, openConfig, handleSync]
  );

  const active = summary?.activePlatforms ?? 0;
  const total = summary?.totalPlatforms ?? all.length;
  const pct = total ? Math.round((active / total) * 100) : 0;
  const canSyncAll = active > 0 && !syncAllMut.isPending;

  const Header = (
    <View style={{ gap: 14, marginBottom: 14 }}>
      {/* Overview */}
      <View style={[styles.hero, { backgroundColor: t.cardBg, borderColor: t.border }]}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: t.textMuted, letterSpacing: 0.5 }}>LEADS IMPORTED</Text>
            <Text style={[styles.heroValue, { color: t.textPrimary }]}>{(summary?.totalLeadsSynced ?? 0).toLocaleString()}</Text>
          </View>
          <View style={[styles.heroBadge, { backgroundColor: t.badgeBg }]}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: t.badgeText }}>
              {active}/{total} active
            </Text>
          </View>
        </View>
        <View style={[styles.track, { backgroundColor: t.inputBg }]}>
          <View style={[styles.fill, { width: `${pct}%`, backgroundColor: t.brand }]} />
        </View>
        <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 8 }}>
          {active
            ? `${active} ${active === 1 ? 'source is' : 'sources are'} importing leads automatically.`
            : 'Connect a source to start importing leads automatically.'}
        </Text>
        {canEdit('Integrations/LeadIntegrations') && (
        <TouchableOpacity
          onPress={handleSyncAll}
          disabled={!canSyncAll}
          style={[styles.primaryBtn, { backgroundColor: t.brand, opacity: canSyncAll ? 1 : 0.5 }]}
          activeOpacity={0.85}
        >
          {syncAllMut.isPending ? <ActivityIndicator size="small" color="#fff" /> : <RefreshCw size={16} color="#fff" />}
          <Text style={styles.primaryText}>{syncAllMut.isPending ? 'Syncing…' : 'Sync all active sources'}</Text>
        </TouchableOpacity>
        )}
      </View>

      {/* Leftover sample data notice */}
      {summary?.hasTestData ? (
        <View style={[styles.notice, { backgroundColor: `${AMBER}14`, borderColor: `${AMBER}55` }]}>
          <Info size={16} color={AMBER} />
          <Text style={{ flex: 1, fontSize: 12, color: t.textPrimary, lineHeight: 17 }}>
            Sample <Text style={{ fontWeight: '800' }}>[TEST]</Text> leads are in your CRM.
          </Text>
          {canDelete('Integrations/LeadIntegrations') && (
          <TouchableOpacity onPress={handleClearTest} disabled={clearMut.isPending} style={[styles.rowCenter, { gap: 4 }]} hitSlop={8}>
            {clearMut.isPending ? <ActivityIndicator size="small" color={DANGER} /> : <Trash2 size={14} color={DANGER} />}
            <Text style={{ fontSize: 12, fontWeight: '800', color: DANGER }}>Clear</Text>
          </TouchableOpacity>
          )}
        </View>
      ) : null}

      {/* Filter tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 16 }} style={{ marginHorizontal: -16, paddingLeft: 16 }}>
        {STATUS_FILTERS.map((f) => {
          const selected = status === f.value;
          return (
            <TouchableOpacity
              key={f.value}
              onPress={() => setStatus(f.value)}
              style={[styles.tab, { backgroundColor: selected ? t.textPrimary : t.cardBg, borderColor: selected ? t.textPrimary : t.border }]}
              accessibilityState={{ selected }}
            >
              <Text style={{ fontSize: 13, fontWeight: selected ? '700' : '600', color: selected ? t.primaryBg : t.textPrimary }}>{f.label}</Text>
              <View style={[styles.tabCount, { backgroundColor: selected ? `${t.primaryBg}33` : t.inputBg }]}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: selected ? t.primaryBg : t.textSecondary }}>{counts[f.value]}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  const Empty = isLoading ? (
    <View style={{ padding: 40, alignItems: 'center' }}>
      <ActivityIndicator size="large" color={t.brand} />
      <Text style={{ color: t.textSecondary, marginTop: 12, fontSize: 13 }}>Loading integrations…</Text>
    </View>
  ) : isError ? (
    <View style={[styles.empty, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <View style={[styles.emptyIcon, { backgroundColor: `${DANGER}1a` }]}>
        <ShieldAlert size={26} color={DANGER} />
      </View>
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>Couldn’t load integrations</Text>
      <Text style={[styles.emptyText, { color: t.textSecondary }]}>{errMsg(error, 'Something went wrong.')}</Text>
      <TouchableOpacity onPress={() => refetch()} style={[styles.primaryBtn, { backgroundColor: t.brand, paddingHorizontal: 24 }]}>
        <Text style={styles.primaryText}>Try again</Text>
      </TouchableOpacity>
    </View>
  ) : (
    <View style={[styles.empty, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <View style={[styles.emptyIcon, { backgroundColor: t.inputBg }]}>
        <SearchX size={26} color={t.textMuted} />
      </View>
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>No sources here</Text>
      <Text style={[styles.emptyText, { color: t.textSecondary }]}>Try a different search or tab.</Text>
      {search || status !== 'all' ? (
        <TouchableOpacity
          onPress={() => {
            setSearch('');
            setStatus('all');
          }}
          style={[styles.secondaryBtn, { borderColor: t.border }]}
        >
          <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }}>Show all sources</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );

  const editingStatus = editing ? statusOf(editing) : 'notset';

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      {/* Top bar — shared list header: back · title · search icon (tap → full-width search bar) */}
      <ScreenHeader
        title="Lead Integrations"
        subtitle={isLoading ? 'Import leads from portals and ad platforms' : `${active}/${total} sources active`}
        search={{ value: search, onChangeText: setSearch, placeholder: 'Search sources' }}
      />

      <FlatList
        data={isLoading || isError ? [] : list}
        keyExtractor={(i) => i.platform}
        renderItem={renderItem}
        extraData={busy}
        ListHeaderComponent={isError ? null : Header}
        ListEmptyComponent={Empty}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ padding: 16, paddingBottom: bottomSpacing + 20, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={[t.brand]} tintColor={t.brand} />}
        initialNumToRender={6}
        windowSize={7}
      />

      {/* Settings sheet */}
      <Modal visible={!!editing} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.overlay}>
            <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setEditing(null)} />
            <View style={[styles.sheet, { backgroundColor: t.primaryBg }]}>
              <View style={[styles.handle, { backgroundColor: t.border }]} />
              {editing ? (
                <>
                  <View style={[styles.rowCenter, { gap: 12, paddingHorizontal: 20 }]}>
                    <View style={[styles.iconTile, { backgroundColor: `${editing.color}17` }]}>
                      <PlatformIcon icon={editing.icon} color={editing.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 17, fontWeight: '800', color: t.textPrimary }}>{editing.displayName}</Text>
                      <Text style={{ fontSize: 12, color: t.textSecondary }}>
                        {editingStatus === 'notset' ? 'Connect this source' : 'Connection settings'}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => setEditing(null)} style={[styles.backBtn, { backgroundColor: t.inputBg }]} hitSlop={6} accessibilityLabel="Close">
                      <X size={18} color={t.textSecondary} />
                    </TouchableOpacity>
                  </View>

                  <ScrollView style={{ marginTop: 16 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12, gap: 14 }} keyboardShouldPersistTaps="handled">
                    {/* Credentials */}
                    <View style={[styles.group, { backgroundColor: t.cardBg, borderColor: t.border }]}>
                      <Text style={[styles.groupTitle, { color: t.textPrimary }]}>Credentials</Text>
                      <Text style={[styles.groupNote, { color: t.textSecondary }]}>Copy these from your {editing.displayName} account.</Text>
                      {editing.fields.map((f) => {
                        const hasError = missing.includes(f.key) && !form[f.key]?.trim();
                        return (
                          <View key={f.key} style={{ marginTop: 12 }}>
                            <Text style={[styles.fieldLabel, { color: t.textPrimary }]}>
                              {f.label}
                              {f.required ? <Text style={{ color: DANGER }}> *</Text> : null}
                            </Text>
                            <View style={[styles.input, { backgroundColor: t.inputBg, borderColor: hasError ? DANGER : t.border }]}>
                              {f.secret ? (
                                <PasswordInput
                                  key={editing.displayName}
                                  value={form[f.key] ?? ''}
                                  onChangeText={(v) => setForm((p) => ({ ...p, [f.key]: v }))}
                                  placeholder={`Enter ${f.label.replace(/\s*\(.*\)$/, '').toLowerCase()}`}
                                  subject={f.label.toLowerCase()}
                                  containerStyle={{ flex: 1 }}
                                  style={{ fontSize: 14 }}
                                />
                              ) : (
                                <TextInput
                                  value={form[f.key] ?? ''}
                                  onChangeText={(v) => setForm((p) => ({ ...p, [f.key]: v }))}
                                  placeholder={`Enter ${f.label.replace(/\s*\(.*\)$/, '').toLowerCase()}`}
                                  placeholderTextColor={t.textMuted}
                                  autoCapitalize="none"
                                  autoCorrect={false}
                                  style={{ flex: 1, color: t.textPrimary, fontSize: 14, paddingVertical: 0 }}
                                />
                              )}
                            </View>
                            {hasError ? <Text style={{ fontSize: 12, color: DANGER, marginTop: 4 }}>This field is required.</Text> : null}
                          </View>
                        );
                      })}
                    </View>

                    {/* Sync */}
                    <View style={[styles.group, { backgroundColor: t.cardBg, borderColor: t.border }]}>
                      <Text style={[styles.groupTitle, { color: t.textPrimary }]}>Sync frequency</Text>
                      <Text style={[styles.groupNote, { color: t.textSecondary }]}>How often new leads are checked for. Defaults to every 5 minutes.</Text>
                      <View style={[styles.rowCenter, { gap: 8, marginTop: 12, flexWrap: 'wrap' }]}>
                        {POLL_PRESETS.map((m) => {
                          const selected = (pollInterval || '5') === String(m);
                          return (
                            <TouchableOpacity
                              key={m}
                              onPress={() => setPollInterval(String(m))}
                              style={[styles.preset, { backgroundColor: selected ? t.textPrimary : t.inputBg, borderColor: selected ? t.textPrimary : t.border }]}
                            >
                              <Text style={{ fontSize: 13, fontWeight: '700', color: selected ? t.primaryBg : t.textPrimary }}>{m} min</Text>
                            </TouchableOpacity>
                          );
                        })}
                        <View style={[styles.input, styles.customInterval, { backgroundColor: t.inputBg, borderColor: POLL_PRESETS.includes(Number(pollInterval || 5)) ? t.border : t.brand }]}>
                          <TextInput
                            value={POLL_PRESETS.includes(Number(pollInterval || 5)) ? '' : pollInterval}
                            onChangeText={(v) => setPollInterval(v.replace(/[^0-9]/g, ''))}
                            placeholder="Custom"
                            placeholderTextColor={t.textMuted}
                            keyboardType="number-pad"
                            maxLength={4}
                            style={{ flex: 1, color: t.textPrimary, fontSize: 13, paddingVertical: 0 }}
                          />
                          <Text style={{ fontSize: 12, color: t.textMuted }}>min</Text>
                        </View>
                      </View>
                    </View>

                    {/* Advanced */}
                    <View style={[styles.group, { backgroundColor: t.cardBg, borderColor: t.border }]}>
                      <Text style={[styles.groupTitle, { color: t.textPrimary }]}>Advanced</Text>
                      <Text style={[styles.groupNote, { color: t.textSecondary }]}>Optional extra configuration as JSON.</Text>
                      <View style={[styles.input, { backgroundColor: t.inputBg, borderColor: t.border, height: 84, alignItems: 'flex-start', paddingVertical: 10, marginTop: 12 }]}>
                        <TextInput
                          value={extraConfig}
                          onChangeText={setExtraConfig}
                          placeholder='{"key": "value"}'
                          placeholderTextColor={t.textMuted}
                          autoCapitalize="none"
                          autoCorrect={false}
                          multiline
                          style={{ flex: 1, height: '100%', color: t.textPrimary, fontSize: 13, paddingVertical: 0, textAlignVertical: 'top' }}
                        />
                      </View>
                    </View>

                    {/* Webhook */}
                    <View style={[styles.group, { backgroundColor: t.cardBg, borderColor: t.border }]}>
                      <Text style={[styles.groupTitle, { color: t.textPrimary }]}>Webhook URL</Text>
                      <Text style={[styles.groupNote, { color: t.textSecondary }]}>Paste this in {editing.displayName} to push leads to your CRM instantly.</Text>
                      <View style={[styles.webhook, { backgroundColor: t.inputBg, borderColor: t.border }]}>
                        <Link size={14} color={t.textSecondary} />
                        <Text style={{ flex: 1, fontSize: 12, color: t.textPrimary }} numberOfLines={2} selectable>
                          {editing.webhookUrl}
                        </Text>
                        <TouchableOpacity onPress={() => Share.share({ message: editing.webhookUrl })} style={[styles.shareBtn, { backgroundColor: t.badgeBg }]} accessibilityLabel="Share webhook URL">
                          <Share2 size={14} color={t.brand} />
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Enable */}
                    <View style={[styles.group, styles.rowCenter, { backgroundColor: t.cardBg, borderColor: enableOnSave ? t.brand : t.border, gap: 12 }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.groupTitle, { color: t.textPrimary }]}>Import leads automatically</Text>
                        <Text style={[styles.groupNote, { color: t.textSecondary }]}>Credentials are verified with the platform when enabled.</Text>
                      </View>
                      <Switch value={enableOnSave} onValueChange={setEnableOnSave} trackColor={{ false: t.border, true: t.brand }} thumbColor="#ffffff" />
                    </View>
                  </ScrollView>

                  <View style={[styles.sheetFooter, { borderTopColor: t.border, backgroundColor: t.cardBg }]}>
                    <TouchableOpacity onPress={() => setEditing(null)} style={[styles.secondaryBtn, { flex: 1, marginTop: 0, borderColor: t.border }]}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={submitConfig}
                      disabled={saveMut.isPending}
                      style={[styles.primaryBtn, { flex: 2, marginTop: 0, backgroundColor: t.brand, opacity: saveMut.isPending ? 0.7 : 1 }]}
                    >
                      {saveMut.isPending ? <ActivityIndicator color="#fff" /> : <CircleCheck size={16} color="#fff" />}
                      <Text style={styles.primaryText}>{editingStatus === 'notset' ? 'Connect' : 'Save changes'}</Text>
                    </TouchableOpacity>
                  </View>
                </>
              ) : null}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4 },

  backBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },

  hero: { borderRadius: 20, borderWidth: 1, padding: 18 },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start' },
  heroValue: { fontSize: 32, fontWeight: '800', marginTop: 4 },
  heroBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 14 },
  fill: { height: 8, borderRadius: 4 },
  primaryBtn: { height: 48, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 16 },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  secondaryBtn: { height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', marginTop: 8 },

  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 38, paddingLeft: 14, paddingRight: 8, borderRadius: 19, borderWidth: 1 },
  tabCount: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },

  card: { borderRadius: 18, borderWidth: 1, padding: 16 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconTile: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  cardDesc: { fontSize: 13, marginTop: 10, lineHeight: 18 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, paddingTop: 12, borderTopWidth: 1 },
  ghostBtn: { height: 36, borderRadius: 11, borderWidth: 1, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  ghostText: { fontSize: 13, fontWeight: '700' },
  connectBtn: { height: 44, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14 },

  empty: { borderRadius: 18, borderWidth: 1, padding: 28, alignItems: 'center', gap: 8 },
  emptyIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginTop: 4 },
  emptyText: { fontSize: 13, textAlign: 'center' },

  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 12, maxHeight: '92%', overflow: 'hidden' },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 14 },
  group: { borderRadius: 16, borderWidth: 1, padding: 14 },
  groupTitle: { fontSize: 14, fontWeight: '700' },
  groupNote: { fontSize: 12, marginTop: 3, lineHeight: 17 },
  fieldLabel: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: { height: 48, borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  preset: { height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  customInterval: { height: 38, width: 104, borderRadius: 19, paddingHorizontal: 12 },
  webhook: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, marginTop: 12 },
  shareBtn: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  sheetFooter: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, borderTopWidth: 1 },
});
