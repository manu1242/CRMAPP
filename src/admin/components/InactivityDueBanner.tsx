import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ChevronRight, X } from 'lucide-react-native';
import { apiClient } from '../../api/apiClient';
import { API_ENDPOINTS } from '../../api/endpoints';
import { useTheme } from '../../contexts/ThemeContext';
import { getAdminTheme } from '../../theme/adminTheme';
import { useInactivityReasonStore } from '../../store/inactivityReasonStore';

interface DueLead {
  leadId: number;
  name?: string;
  stage?: string;
  lastActivityAt?: string;
  dueAt?: string;
  canSubmitReason?: boolean;
}

const fmt = (v?: string) => {
  if (!v) return '-';
  const d = new Date(v);
  return isNaN(d.getTime())
    ? v
    : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

/** Web parity: list of the agent's leads that are past the inactivity threshold and owe a reason. */
export default function InactivityDueBanner() {
  const { isDark } = useTheme();
  const theme = getAdminTheme(isDark);
  const openPrompt = useInactivityReasonStore((s) => s.open);
  const promptOpen = useInactivityReasonStore((s) => !!s.prompt);
  const [listOpen, setListOpen] = useState(false);

  const { data } = useQuery({
    queryKey: ['inactivityReasons', promptOpen],
    queryFn: async () => {
      const res: any = await apiClient.get(API_ENDPOINTS.LEAD_ACTIONS.INACTIVITY_PENDING);
      const list: DueLead[] = res?.data?.dueLeads ?? [];
      return list.filter((l) => l.canSubmitReason !== false);
    },
    staleTime: 60_000,
    retry: false,
  });

  const due = data ?? [];
  if (due.length === 0) return null;

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setListOpen(true)}
        style={[styles.banner, { backgroundColor: theme.cardBg, borderColor: theme.border }]}
      >
        <AlertTriangle size={16} color="#d97706" />
        <Text style={[styles.bannerText, { color: theme.textPrimary }]} numberOfLines={2}>
          {due.length} {due.length === 1 ? 'lead needs' : 'leads need'} an inactivity reason
        </Text>
        <ChevronRight size={16} color={theme.textSecondary} />
      </TouchableOpacity>

      <Modal visible={listOpen} transparent animationType="fade" onRequestClose={() => setListOpen(false)}>
        <View style={styles.overlay}>
          <View style={[styles.card, { backgroundColor: theme.cardBg, borderColor: theme.border }]}>
            <View style={styles.header}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>Reasons due</Text>
              <TouchableOpacity onPress={() => setListOpen(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 420 }}>
              {due.map((l) => (
                <TouchableOpacity
                  key={l.leadId}
                  onPress={() => {
                    setListOpen(false);
                    openPrompt({ leadId: l.leadId, leadName: l.name });
                  }}
                  style={[styles.row, { borderColor: theme.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                      {l.name || `Lead #${l.leadId}`}
                    </Text>
                    <Text style={[styles.rowSub, { color: theme.textSecondary }]} numberOfLines={1}>
                      {l.stage || 'New'} · Last activity {fmt(l.lastActivityAt)} · Due {fmt(l.dueAt)}
                    </Text>
                  </View>
                  <ChevronRight size={16} color={theme.textSecondary} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 10,
    paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1,
  },
  bannerText: { flex: 1, fontSize: 13, fontWeight: '600' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 18 },
  card: { width: '100%', maxWidth: 440, borderRadius: 14, borderWidth: 1, padding: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  title: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: 1 },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  rowSub: { fontSize: 12, marginTop: 2 },
});
