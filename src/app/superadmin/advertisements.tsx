import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, RefreshControl, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import { Pencil, Plus, Trash2 } from 'lucide-react-native';
import ScreenHeader from '../../admin/components/ScreenHeader';
import { useTheme } from '../../contexts/ThemeContext';
import { useBottomNavSpacing } from '../../hooks/useBottomNavSpacing';
import { advertisementError, advertisementsApi } from '../../superadmin/advertisements/advertisementsApi';
import CampaignEditor from '../../superadmin/advertisements/CampaignEditor';
import { CampaignForm, CampaignSummary, newCampaign } from '../../superadmin/advertisements/campaignForm';
import { getSuperAdminTheme } from '../../theme/adminTheme';
import { formatDateValue, formatTimeValue, nowInCrm } from '../../utils/crmDateTime';

const KEY = ['superadmin-advertisements'];
const moment = (value: string) => `${formatDateValue(value)}, ${formatTimeValue(value)}`;
const statusColor = (status: string) => (/active|running|live/i.test(status) && !/inactive/i.test(status) ? '#059669' : /schedul|upcoming/i.test(status) ? '#2563eb' : '#6b7280');

/** Promotions shown to company users in the web CRM and the app (web SuperAdmin "Advertisements"). */
export default function AdvertisementsScreen() {
  const router = useRouter();
  const { isDark } = useTheme();
  const t = getSuperAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<CampaignForm | null>(null);
  const [openingId, setOpeningId] = useState<number | null>(null);

  const { data, isLoading, isRefetching, error, refetch } = useQuery({ queryKey: KEY, queryFn: advertisementsApi.list, retry: false });

  const done = (title: string) => ({
    onSuccess: (res: { message?: string }) => {
      Toast.show({ type: 'success', text1: title, text2: res?.message });
      return queryClient.invalidateQueries({ queryKey: KEY });
    },
    onError: (err: any) => Toast.show({ type: 'error', text1: 'That didn’t work', text2: advertisementError(err) }),
  });
  const toggle = useMutation({ mutationFn: (c: CampaignSummary) => advertisementsApi.setEnabled(c.id, !c.isEnabled), ...done('Campaign updated') });
  const remove = useMutation({ mutationFn: (id: number) => advertisementsApi.remove(id), ...done('Campaign deleted') });
  const saved = done('Campaign saved');
  const save = useMutation({
    mutationFn: advertisementsApi.save,
    onError: saved.onError,
    onSuccess: (res) => {
      setEditing(null);
      return saved.onSuccess(res);
    },
  });

  const leaveEditor = useCallback(() => {
    if (save.isPending) return;
    Alert.alert('Leave without saving?', 'Changes to this campaign will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => setEditing(null) },
    ]);
  }, [save.isPending]);

  useEffect(() => {
    if (!editing) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      leaveEditor();
      return true;
    });
    return () => sub.remove();
  }, [editing, leaveEditor]);

  const open = async (id: number) => {
    setOpeningId(id);
    try {
      setEditing(await advertisementsApi.get(id));
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Couldn’t open the campaign', text2: advertisementError(err) });
    } finally {
      setOpeningId(null);
    }
  };

  const confirmDelete = (c: CampaignSummary) =>
    Alert.alert('Delete campaign?', `“${c.name}” and its slides will be deleted permanently.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(c.id) },
    ]);

  if (editing) {
    return (
      <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
        <ScreenHeader title={editing.id ? 'Edit campaign' : 'New campaign'} onBack={leaveEditor} />
        <CampaignEditor t={t} initial={editing} saving={save.isPending} bottomSpacing={bottomSpacing} onSave={(form) => save.mutate(form)} />
      </View>
    );
  }

  const busy = toggle.isPending || remove.isPending || openingId !== null;
  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ScreenHeader
        title="Advertisements"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/superadmin/dashboard'))}
        actions={error ? [] : [{ key: 'add', icon: Plus, label: 'New campaign', primary: true, onPress: () => setEditing(newCampaign(nowInCrm().date)) }]}
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: bottomSpacing + 16, gap: 12 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={t.textSecondary} />}
      >
        {isLoading ? (
          <ActivityIndicator size="large" color={t.textSecondary} style={{ marginTop: 48 }} />
        ) : error ? (
          <View style={styles.empty}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: t.textPrimary }}>Couldn’t load advertisements</Text>
            <Text style={{ fontSize: 14, textAlign: 'center', color: t.textSecondary }}>{advertisementError(error)}</Text>
            <TouchableOpacity onPress={() => refetch()} accessibilityRole="button" style={[styles.retry, { borderColor: t.border }]}>
              <Text style={{ fontWeight: '600', color: t.textPrimary }}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : !data?.length ? (
          <View style={styles.empty}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: t.textPrimary }}>No campaigns yet</Text>
            <Text style={{ fontSize: 14, textAlign: 'center', color: t.textSecondary }}>Tap + to create a promotion for company users.</Text>
          </View>
        ) : (
          data.map((c) => (
            <View key={c.id} style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}>
              <View style={styles.row}>
                <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: t.textPrimary }}>{c.name}</Text>
                <Text style={{ fontSize: 13, fontWeight: '700', color: statusColor(c.status) }}>{c.status}</Text>
              </View>
              <Text style={{ fontSize: 13, lineHeight: 20, color: t.textSecondary }}>
                {moment(c.startDateTimeIst)} to {moment(c.endDateTimeIst)}
                {'\n'}
                {c.slideCount} {c.slideCount === 1 ? 'slide' : 'slides'}, up to {c.maxShowsPerUser} per user, {c.cooldownHours} h between shows
              </Text>
              <View style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border, paddingTop: 10 }]}>
                <Switch value={c.isEnabled} disabled={busy} onValueChange={() => toggle.mutate(c)} accessibilityLabel={`${c.name} enabled`} trackColor={{ true: t.brand }} />
                <Text style={{ flex: 1, fontSize: 14, color: t.textSecondary }}>{c.isEnabled ? 'Enabled' : 'Disabled'}</Text>
                <TouchableOpacity onPress={() => open(c.id)} disabled={busy} accessibilityRole="button" accessibilityLabel={`Edit ${c.name}`} style={styles.icon}>
                  {openingId === c.id ? <ActivityIndicator size="small" color={t.textSecondary} /> : <Pencil size={18} color={t.textPrimary} />}
                </TouchableOpacity>
                <TouchableOpacity onPress={() => confirmDelete(c)} disabled={busy} accessibilityRole="button" accessibilityLabel={`Delete ${c.name}`} style={styles.icon}>
                  <Trash2 size={18} color="#dc2626" />
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: 8, paddingTop: 64, paddingHorizontal: 24 },
  retry: { marginTop: 8, minHeight: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 20, justifyContent: 'center' },
});
