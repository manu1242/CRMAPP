import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { AdminThemeTokens } from '../../../theme/adminTheme';

const MAX_LENGTH = 500;

interface Props {
  t: AdminThemeTokens;
  visible: boolean;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (reason: string) => void;
}

/** Web Calendar "Logout" prompt: attendance can only be closed with a reason. */
export default function LogoutReasonModal({ t, visible, busy, onCancel, onSubmit }: Props) {
  const [reason, setReason] = useState('');
  const trimmed = reason.trim();
  const disabled = busy || !trimmed;

  return (
    <Modal visible={visible} transparent animationType="fade" onShow={() => setReason('')} onRequestClose={() => !busy && onCancel()}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => !busy && onCancel()} accessibilityLabel="Close" />
        <View style={[styles.dialog, { backgroundColor: t.cardBg, borderColor: t.border }]}>
          <Text style={[styles.title, { color: t.textPrimary }]}>Why are you logging out?</Text>
          <Text style={[styles.hint, { color: t.textSecondary }]}>Your reason is saved with today&apos;s attendance.</Text>
          <TextInput
            value={reason}
            onChangeText={setReason}
            maxLength={MAX_LENGTH}
            multiline
            autoFocus
            editable={!busy}
            placeholder="For example: end of shift, lunch break, site visit"
            placeholderTextColor={t.textMuted}
            style={[styles.input, { backgroundColor: t.inputBg, borderColor: t.border, color: t.textPrimary }]}
          />
          <Text style={[styles.count, { color: t.textMuted }]}>{reason.length}/{MAX_LENGTH}</Text>
          <View style={styles.actions}>
            <TouchableOpacity onPress={onCancel} disabled={busy} style={[styles.button, { borderWidth: 1, borderColor: t.border }]}>
              <Text style={[styles.buttonText, { color: t.textPrimary }]}>Stay logged in</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onSubmit(trimmed)}
              disabled={disabled}
              accessibilityState={{ disabled }}
              style={[styles.button, { backgroundColor: '#ef4444', opacity: disabled ? 0.55 : 1 }]}
            >
              {busy ? <ActivityIndicator size="small" color="#ffffff" /> : <Text style={[styles.buttonText, { color: '#ffffff' }]}>Log out</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.5)' },
  dialog: { borderRadius: 16, borderWidth: 1, padding: 18, gap: 8 },
  title: { fontSize: 16, fontWeight: '800' },
  hint: { fontSize: 13 },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, minHeight: 90, textAlignVertical: 'top', fontSize: 14, marginTop: 4 },
  count: { fontSize: 11, textAlign: 'right' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  button: { flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 14, fontWeight: '700' },
});
