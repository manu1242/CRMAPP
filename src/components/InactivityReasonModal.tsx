import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { useQueryClient } from '@tanstack/react-query';
import { Clock } from 'lucide-react-native';
import { apiClient } from '../api/apiClient';
import { API_ENDPOINTS } from '../api/endpoints';
import { useTheme } from '../contexts/ThemeContext';
import { getAdminTheme } from '../theme/adminTheme';
import { useInactivityReasonStore } from '../store/inactivityReasonStore';

/**
 * Web parity (LeadInactivityGuardFilter): when the agent left a lead idle past the configured
 * threshold, lead actions answer 409 and the agent must give a reason before continuing.
 */
export default function InactivityReasonModal() {
  const prompt = useInactivityReasonStore((s) => s.prompt);
  const close = useInactivityReasonStore((s) => s.close);
  const queryClient = useQueryClient();
  const { isDark } = useTheme();
  const theme = getAdminTheme(isDark);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  // Clear the text when a new prompt opens (render-time reset instead of an effect)
  const [shownFor, setShownFor] = useState(prompt);
  if (prompt !== shownFor) {
    setShownFor(prompt);
    setReason('');
  }

  if (!prompt) return null;

  const submit = async () => {
    const text = reason.trim();
    if (text.length < 3) {
      Toast.show({ type: 'error', text1: 'Reason required', text2: 'Please enter at least 3 characters.' });
      return;
    }
    try {
      setSaving(true);
      const res: any = await apiClient.post(API_ENDPOINTS.LEAD_ACTIONS.INACTIVITY_SUBMIT, {
        leadId: prompt.leadId,
        reason: text,
      });
      if (res && res.success === false) {
        Toast.show({ type: 'error', text1: 'Not saved', text2: res.message || 'Could not save the reason.' });
        return;
      }
      Toast.show({ type: 'success', text1: 'Reason saved', text2: 'You can continue working on this lead.' });
      queryClient.invalidateQueries({ queryKey: ['inactivityReasons'] });
      queryClient.invalidateQueries({ queryKey: ['leadDetails', String(prompt.leadId)] });
      close();
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Not saved',
        text2: err?.response?.data?.message || err?.message || 'Could not save the reason.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: theme.cardBg, borderColor: theme.border }]}>
          <View style={styles.headerRow}>
            <View style={[styles.iconWrap, { backgroundColor: theme.inputBg }]}>
              <Clock size={18} color={theme.textSecondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>Reason required</Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={1}>
                {prompt.leadName ? `${prompt.leadName} · ` : ''}Lead #{prompt.leadId}
              </Text>
            </View>
          </View>
          <Text style={[styles.message, { color: theme.textSecondary }]}>
            {prompt.message || 'This lead has had no activity for too long. Enter a reason to continue.'}
          </Text>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="Why was there no activity on this lead?"
            placeholderTextColor={theme.textSecondary}
            multiline
            maxLength={1000}
            style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.textPrimary }]}
          />
          <View style={styles.footer}>
            <TouchableOpacity onPress={close} disabled={saving} style={[styles.btn, { borderWidth: 1, borderColor: theme.border }]}>
              <Text style={{ color: theme.textPrimary, fontWeight: '600', fontSize: 13 }}>Later</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={submit} disabled={saving} style={[styles.btn, { backgroundColor: theme.brand }]}>
              {saving ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Submit Reason</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 18 },
  card: { width: '100%', maxWidth: 420, borderRadius: 14, borderWidth: 1, padding: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  iconWrap: { width: 36, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 2 },
  message: { fontSize: 13, lineHeight: 18, marginBottom: 10 },
  input: { height: 100, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingTop: 8, fontSize: 13, textAlignVertical: 'top' },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 14 },
  btn: { minWidth: 92, alignItems: 'center', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 8 },
});
