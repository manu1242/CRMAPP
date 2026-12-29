import React, { useMemo, useState } from 'react';
import { Modal, View, Text, TouchableOpacity } from 'react-native';
import { ChevronLeft, ChevronRight, X, Calendar } from 'lucide-react-native';
import { AdminThemeTokens } from '../../../theme/adminTheme';
import { rs } from './reportStyles';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pad = (n: number) => String(n).padStart(2, '0');

/** yyyy-MM-dd in local time (the web date inputs use the same format). */
export const toIsoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const parseIsoDate = (value?: string | null): Date | null => {
  if (!value) return null;
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
};

/** "02 Nov 2026" — same as the web dd MMM yyyy. */
export const formatDisplayDate = (value?: string | null) => {
  const d = parseIsoDate(value);
  return d ? `${pad(d.getDate())} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}` : '—';
};

/** Tappable "From / To" field that opens the calendar. */
export function DateFieldButton({
  t,
  label,
  value,
  highlighted,
  onPress,
}: {
  t: AdminThemeTokens;
  label: string;
  value?: string | null;
  highlighted?: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[rs.search, { backgroundColor: t.inputBg, borderColor: highlighted ? t.brand : t.border }]}
    >
      <Calendar size={15} color={t.textSecondary} />
      <View>
        <Text style={{ fontSize: 10, fontWeight: '700', color: t.textMuted }}>{label}</Text>
        <Text style={{ fontSize: 13, fontWeight: '600', color: t.textPrimary }}>{formatDisplayDate(value)}</Text>
      </View>
    </TouchableOpacity>
  );
}

interface Props {
  t: AdminThemeTokens;
  visible: boolean;
  title: string;
  value?: string | null;
  /** Latest selectable date (yyyy-MM-dd). The web clamps report ranges to today. */
  maxDate?: string;
  minDate?: string;
  confirmLabel?: string;
  onConfirm: (iso: string) => void;
  onCancel: () => void;
}

export function DatePickerModal({ t, visible, title, value, maxDate, minDate, confirmLabel = 'Select', onConfirm, onCancel }: Props) {
  const initial = parseIsoDate(value) ?? parseIsoDate(maxDate) ?? new Date();
  const [cursor, setCursor] = useState(new Date(initial.getFullYear(), initial.getMonth(), 1));
  const [selected, setSelected] = useState<string | null>(value ?? null);

  // Re-sync with the current value every time the picker opens (Modal onShow event).
  const handleShow = () => {
    const start = parseIsoDate(value) ?? parseIsoDate(maxDate) ?? new Date();
    setCursor(new Date(start.getFullYear(), start.getMonth(), 1));
    setSelected(value ?? null);
  };

  const cells = useMemo(() => {
    const firstWeekday = (cursor.getDay() + 6) % 7; // Monday first
    const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    const list: (string | null)[] = Array.from({ length: firstWeekday }, () => null);
    for (let day = 1; day <= daysInMonth; day++) {
      list.push(toIsoDate(new Date(cursor.getFullYear(), cursor.getMonth(), day)));
    }
    while (list.length % 7) list.push(null);
    return list;
  }, [cursor]);

  const isDisabled = (iso: string) => (!!maxDate && iso > maxDate) || (!!minDate && iso < minDate);
  const moveMonth = (delta: number) => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1));
  const nextDisabled = !!maxDate && toIsoDate(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)) > maxDate;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} onShow={handleShow}>
      <View style={[rs.overlay, { justifyContent: 'center', padding: 20 }]}>
        <View style={[rs.card, { backgroundColor: t.cardBg, borderColor: t.border, padding: 18 }]}>
          <View style={rs.rowBetween}>
            <Text style={[rs.sheetTitle, { color: t.textPrimary }]}>{title}</Text>
            <TouchableOpacity onPress={onCancel} hitSlop={8}>
              <X size={20} color={t.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={[rs.rowBetween, { marginTop: 14 }]}>
            <TouchableOpacity onPress={() => moveMonth(-1)} style={[rs.backBtn, { backgroundColor: t.inputBg }]}>
              <ChevronLeft size={18} color={t.textPrimary} />
            </TouchableOpacity>
            <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>
              {MONTHS[cursor.getMonth()]} {cursor.getFullYear()}
            </Text>
            <TouchableOpacity
              onPress={() => moveMonth(1)}
              disabled={nextDisabled}
              style={[rs.backBtn, { backgroundColor: t.inputBg, opacity: nextDisabled ? 0.4 : 1 }]}
            >
              <ChevronRight size={18} color={t.textPrimary} />
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: 'row', marginTop: 12 }}>
            {WEEKDAYS.map((day) => (
              <Text key={day} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: t.textMuted }}>
                {day}
              </Text>
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
            {cells.map((iso, index) => {
              if (!iso) return <View key={`e${index}`} style={{ width: `${100 / 7}%`, height: 40 }} />;
              const disabled = isDisabled(iso);
              const active = iso === selected;
              return (
                <TouchableOpacity
                  key={iso}
                  disabled={disabled}
                  onPress={() => setSelected(iso)}
                  style={{ width: `${100 / 7}%`, height: 40, alignItems: 'center', justifyContent: 'center' }}
                >
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: active ? t.brand : 'transparent',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: active ? '800' : '500',
                        color: active ? t.activePillText : disabled ? t.textMuted : t.textPrimary,
                        opacity: disabled ? 0.45 : 1,
                      }}
                    >
                      {Number(iso.slice(8, 10))}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <TouchableOpacity onPress={onCancel} style={[rs.secondaryBtn, { flex: 1, borderColor: t.border }]}>
              <Text style={[rs.secondaryBtnText, { color: t.textPrimary }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={!selected || isDisabled(selected)}
              onPress={() => selected && onConfirm(selected)}
              style={[rs.primaryBtn, { flex: 1, backgroundColor: t.brand, opacity: selected && !isDisabled(selected) ? 1 : 0.5 }]}
            >
              <Text style={rs.primaryBtnText}>{confirmLabel}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
