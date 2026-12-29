import React, { useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import { MessageCircle, Pencil, Phone, Plus, Star, Trash2 } from 'lucide-react-native';
import { apiClient } from '../../api/apiClient';
import { API_ENDPOINTS } from '../../api/endpoints';
import { useTheme } from '../../contexts/ThemeContext';
import { getAdminTheme } from '../../theme/adminTheme';
import { LeadPhone } from '../models/LeadTypes';
import { Sheet } from './LeadListSheets';

interface PhoneMeta {
  canEdit: boolean;
  labels: string[];
  maxPhones: number;
}

interface DraftPhone {
  key: string;
  phoneNumber: string;
  label: string;
  isPrimary: boolean;
}

let draftKey = 0;
const nextKey = () => `p${++draftKey}`;
const digits = (value: string) => value.replace(/[^0-9]/g, '');

/**
 * Web Lead details → Phone: every number with its label (Primary first) and call / WhatsApp per number,
 * plus the "Manage phone numbers" editor (web /leads/save-phones): up to 5 numbers, a label each,
 * exactly one Primary, 10 digits, no duplicates — the server applies the same rules.
 */
export default function LeadPhonesCard({
  leadId,
  phones,
  fallbackPhone,
  onCall,
  onSaved,
}: {
  leadId: number;
  phones?: LeadPhone[];
  /** Lead.Contact when the lead has no phone rows yet (web shows it as Primary). */
  fallbackPhone?: string;
  onCall: (phoneNumber: string) => void;
  onSaved: () => void;
}) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const meta = useQuery({
    queryKey: ['leadPhonesMeta'],
    queryFn: () => apiClient.get<{ data: PhoneMeta }>(API_ENDPOINTS.LEAD_PHONES.META),
    select: (res) => res.data,
    staleTime: 5 * 60 * 1000,
  });
  const canEdit = !!meta.data?.canEdit;
  const labels = meta.data?.labels ?? ['Primary', 'Alternate', 'WhatsApp', 'Spouse', 'Office', 'Family'];
  const maxPhones = meta.data?.maxPhones ?? 5;

  const list: LeadPhone[] = phones?.length
    ? [...phones].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
    : fallbackPhone
      ? [{ phoneNumber: fallbackPhone, label: 'Primary', isPrimary: true }]
      : [];

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DraftPhone[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const startEdit = () => {
    setDraft(
      (list.length ? list : [{ phoneNumber: '', label: 'Primary', isPrimary: true }]).map((p) => ({
        key: nextKey(),
        phoneNumber: digits(p.phoneNumber),
        label: p.label || (p.isPrimary ? 'Primary' : 'Alternate'),
        isPrimary: p.isPrimary,
      }))
    );
    setError(null);
    setOpen(true);
  };

  const update = (key: string, patch: Partial<DraftPhone>) => {
    setError(null);
    setDraft((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };
  const makePrimary = (key: string) => setDraft((rows) => rows.map((row) => ({ ...row, isPrimary: row.key === key })));
  const remove = (key: string) =>
    setDraft((rows) => {
      const next = rows.filter((row) => row.key !== key);
      if (next.length && !next.some((row) => row.isPrimary)) next[0] = { ...next[0], isPrimary: true };
      return next;
    });
  const add = () =>
    setDraft((rows) => (rows.length >= maxPhones ? rows : [...rows, { key: nextKey(), phoneNumber: '', label: 'Alternate', isPrimary: rows.length === 0 }]));

  const save = async () => {
    // Same checks as the web (server re-validates)
    if (!draft.length) return setError('At least one phone number is required.');
    if (draft.some((row) => !/^\d{10}$/.test(row.phoneNumber))) return setError('Phone numbers must contain exactly 10 digits.');
    if (draft.some((row) => !row.label.trim())) return setError('A label is required for each phone number.');
    if (new Set(draft.map((row) => row.phoneNumber)).size !== draft.length) return setError('Duplicate phone numbers are not allowed within a lead.');
    if (draft.filter((row) => row.isPrimary).length !== 1) return setError('Exactly one phone number must be marked Primary.');
    setSaving(true);
    try {
      await apiClient.post(
        API_ENDPOINTS.LEAD_PHONES.SAVE(leadId),
        draft.map(({ phoneNumber, label, isPrimary }) => ({ phoneNumber, label: label.trim(), isPrimary }))
      );
      Toast.show({ type: 'success', text1: 'Phone numbers saved' });
      setOpen(false);
      onSaved();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Couldn’t save the phone numbers.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: t.textPrimary }]}>{`Phone numbers${list.length > 1 ? ` · ${list.length}` : ''}`}</Text>
        {canEdit ? (
          <TouchableOpacity onPress={startEdit} style={[styles.manage, { backgroundColor: t.badgeBg }]} accessibilityLabel="Manage phone numbers">
            <Pencil size={13} color={t.brand} />
            <Text style={{ fontSize: 12.5, fontWeight: '800', color: t.brand }}>Manage</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {list.length === 0 ? (
        <Text style={{ fontSize: 13, color: t.textSecondary }}>No phone number</Text>
      ) : (
        list.map((p, index) => (
          <View key={`${p.phoneNumber}-${index}`} style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>{p.phoneNumber}</Text>
              <View style={styles.labelRow}>
                {p.isPrimary ? <Star size={11} color="#f59e0b" fill="#f59e0b" /> : null}
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: p.isPrimary ? '#f59e0b' : t.textSecondary }}>
                  {p.isPrimary && p.label.toLowerCase() !== 'primary' ? `Primary · ${p.label}` : p.label}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={() => onCall(p.phoneNumber)} style={[styles.action, { backgroundColor: '#10b9811a' }]} accessibilityLabel={`Call ${p.phoneNumber}`}>
              <Phone size={16} color="#10b981" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => Linking.openURL(`https://wa.me/${digits(p.phoneNumber)}`)}
              style={[styles.action, { backgroundColor: '#22c55e1a' }]}
              accessibilityLabel={`WhatsApp ${p.phoneNumber}`}
            >
              <MessageCircle size={16} color="#22c55e" />
            </TouchableOpacity>
          </View>
        ))
      )}

      <Sheet
        visible={open}
        title="Manage phone numbers"
        subtitle={`Up to ${maxPhones} numbers · one Primary`}
        onClose={() => !saving && setOpen(false)}
        footer={
          <View style={{ gap: 10 }}>
            {error ? <Text style={{ color: '#ef4444', fontSize: 12.5, fontWeight: '600' }}>{error}</Text> : null}
            <TouchableOpacity onPress={save} disabled={saving} style={[styles.saveBtn, { backgroundColor: t.brand, opacity: saving ? 0.6 : 1 }]}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Save all numbers</Text>}
            </TouchableOpacity>
          </View>
        }
      >
        {draft.map((row) => (
          <View key={row.key} style={[styles.editRow, { borderColor: row.isPrimary ? '#f59e0b' : t.border }]}>
            <View style={styles.editTop}>
              <TextInput
                value={row.phoneNumber}
                onChangeText={(v) => update(row.key, { phoneNumber: digits(v).slice(0, 10) })}
                placeholder="10-digit number"
                placeholderTextColor={t.textMuted}
                keyboardType="phone-pad"
                maxLength={10}
                style={[styles.input, { color: t.textPrimary, backgroundColor: t.inputBg }]}
              />
              <TouchableOpacity
                onPress={() => makePrimary(row.key)}
                style={[styles.primaryToggle, { backgroundColor: row.isPrimary ? '#f59e0b1f' : t.inputBg }]}
                accessibilityLabel={row.isPrimary ? 'Primary number' : 'Make primary'}
              >
                <Star size={15} color={row.isPrimary ? '#f59e0b' : t.textMuted} fill={row.isPrimary ? '#f59e0b' : 'none'} />
                <Text style={{ fontSize: 12, fontWeight: '800', color: row.isPrimary ? '#f59e0b' : t.textSecondary }}>Primary</Text>
              </TouchableOpacity>
              {draft.length > 1 ? (
                <TouchableOpacity onPress={() => remove(row.key)} hitSlop={8} accessibilityLabel="Remove number">
                  <Trash2 size={17} color="#ef4444" />
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={styles.labels}>
              {labels.map((label) => {
                const on = row.label.toLowerCase() === label.toLowerCase();
                return (
                  <TouchableOpacity key={label} onPress={() => update(row.key, { label })} style={[styles.chip, { backgroundColor: on ? t.textPrimary : t.inputBg }]}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: on ? t.primaryBg : t.textSecondary }}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              value={row.label}
              onChangeText={(v) => update(row.key, { label: v.slice(0, 30) })}
              placeholder="Or type a label"
              placeholderTextColor={t.textMuted}
              style={[styles.input, { color: t.textPrimary, backgroundColor: t.inputBg, marginTop: 8 }]}
            />
          </View>
        ))}
        {draft.length < maxPhones ? (
          <TouchableOpacity onPress={add} style={[styles.addRow, { borderColor: t.border }]}>
            <Plus size={16} color={t.brand} />
            <Text style={{ fontSize: 13.5, fontWeight: '800', color: t.brand }}>Add number</Text>
          </TouchableOpacity>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, padding: 14, marginTop: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  title: { fontSize: 15, fontWeight: '800' },
  manage: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, paddingHorizontal: 11, borderRadius: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  action: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  editRow: { borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 10 },
  editTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, height: 44, borderRadius: 12, paddingHorizontal: 12, fontSize: 15 },
  primaryToggle: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 44, paddingHorizontal: 10, borderRadius: 12 },
  labels: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { height: 30, paddingHorizontal: 11, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 46, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed' },
  saveBtn: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
