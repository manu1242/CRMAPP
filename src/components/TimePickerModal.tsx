import React, { useState } from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { Minus, Plus, X } from 'lucide-react-native';
import { AdminThemeTokens } from '../theme/adminTheme';
import { rs } from '../admin/reports/components/reportStyles';
import { formatTimeValue, toTimeValue } from '../utils/crmDateTime';

const DIAL = 232;
const NUMBER = 42;
const pad = (n: number) => String(n).padStart(2, '0');

interface Props {
  t: AdminThemeTokens;
  visible: boolean;
  title: string;
  /** "HH:mm" (24-hour) */
  value?: string | null;
  onConfirm: (time: string) => void;
  onCancel: () => void;
}

/** Clock dial: tap the hour, then the minute (5-minute steps on the dial, − / + for single minutes). */
export function TimePickerModal({ t, visible, title, value, onConfirm, onCancel }: Props) {
  const [hour, setHour] = useState(10); // 0–23
  const [minute, setMinute] = useState(0);
  const [part, setPart] = useState<'hour' | 'minute'>('hour');

  // Start from the current value every time the picker opens
  const handleShow = () => {
    const [h, m] = (toTimeValue(value) ?? '10:00').split(':').map(Number);
    setHour(h);
    setMinute(m);
    setPart('hour');
  };

  const isPm = hour >= 12;
  const hour12 = hour % 12 || 12;
  const time = `${pad(hour)}:${pad(minute)}`;
  const numbers = part === 'hour' ? [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
  const angle = part === 'hour' ? (hour12 % 12) * 30 : minute * 6;
  const radius = DIAL / 2 - NUMBER / 2 - 6;

  const pick = (n: number) => {
    if (part === 'hour') {
      setHour((n % 12) + (isPm ? 12 : 0));
      setPart('minute');
    } else setMinute(n);
  };
  const setPm = (pm: boolean) => setHour((h) => (h % 12) + (pm ? 12 : 0));

  const partButton = (key: 'hour' | 'minute', text: string) => (
    <TouchableOpacity
      onPress={() => setPart(key)}
      accessibilityRole="button"
      accessibilityLabel={key === 'hour' ? `Hour ${hour12}` : `Minute ${minute}`}
      accessibilityState={{ selected: part === key }}
      style={{
        minWidth: 68, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
        backgroundColor: t.inputBg, borderWidth: 1.5, borderColor: part === key ? t.brand : 'transparent',
      }}
    >
      <Text style={{ fontSize: 30, fontWeight: '800', color: t.textPrimary }}>{text}</Text>
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} onShow={handleShow}>
      <View style={[rs.overlay, { justifyContent: 'center', padding: 20 }]}>
        <View style={[rs.card, { backgroundColor: t.cardBg, borderColor: t.border, padding: 18, width: '100%', maxWidth: 380, alignSelf: 'center' }]}>
          <View style={rs.rowBetween}>
            <Text style={[rs.sheetTitle, { color: t.textPrimary }]}>{title}</Text>
            <TouchableOpacity onPress={onCancel} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
              <X size={20} color={t.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14 }}>
            {partButton('hour', pad(hour12))}
            <Text style={{ fontSize: 28, fontWeight: '800', color: t.textPrimary }}>:</Text>
            {partButton('minute', pad(minute))}
            <View style={{ marginLeft: 6, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: t.border }}>
              {[false, true].map((pm) => (
                <TouchableOpacity
                  key={String(pm)}
                  onPress={() => setPm(pm)}
                  accessibilityRole="button"
                  accessibilityLabel={pm ? 'PM' : 'AM'}
                  accessibilityState={{ selected: pm === isPm }}
                  style={{ width: 50, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: pm === isPm ? t.brand : 'transparent' }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '800', color: pm === isPm ? t.activePillText : t.textSecondary }}>{pm ? 'PM' : 'AM'}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={{ width: DIAL, height: DIAL, borderRadius: DIAL / 2, backgroundColor: t.inputBg, alignSelf: 'center', marginTop: 16 }}>
            {/* Hand: a full-width box rotated about the centre, with the line drawn in its upper half */}
            <View
              pointerEvents="none"
              style={{ position: 'absolute', left: DIAL / 2 - 1, top: DIAL / 2 - radius, width: 2, height: radius * 2, transform: [{ rotate: `${angle}deg` }] }}
            >
              <View style={{ width: 2, height: radius, backgroundColor: t.brand }} />
            </View>
            <View pointerEvents="none" style={{ position: 'absolute', left: DIAL / 2 - 4, top: DIAL / 2 - 4, width: 8, height: 8, borderRadius: 4, backgroundColor: t.brand }} />
            {numbers.map((n, i) => {
              const a = (i * 30 * Math.PI) / 180;
              const active = part === 'hour' ? n === hour12 : n === minute;
              return (
                <TouchableOpacity
                  key={n}
                  onPress={() => pick(n)}
                  accessibilityRole="button"
                  accessibilityLabel={part === 'hour' ? `${n} o'clock` : `${n} minutes`}
                  accessibilityState={{ selected: active }}
                  style={{
                    position: 'absolute', width: NUMBER, height: NUMBER, borderRadius: NUMBER / 2,
                    left: DIAL / 2 + radius * Math.sin(a) - NUMBER / 2, top: DIAL / 2 - radius * Math.cos(a) - NUMBER / 2,
                    alignItems: 'center', justifyContent: 'center', backgroundColor: active ? t.brand : 'transparent',
                  }}
                >
                  <Text style={{ fontSize: 15, fontWeight: active ? '800' : '600', color: active ? t.activePillText : t.textPrimary }}>
                    {part === 'hour' ? n : pad(n)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ height: 44, marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
            {part === 'minute' ? (
              <>
                <TouchableOpacity onPress={() => setMinute((m) => (m + 59) % 60)} accessibilityRole="button" accessibilityLabel="One minute earlier" style={[rs.backBtn, { backgroundColor: t.inputBg }]}>
                  <Minus size={16} color={t.textPrimary} />
                </TouchableOpacity>
                <Text style={{ fontSize: 13, fontWeight: '600', color: t.textSecondary }}>1 minute</Text>
                <TouchableOpacity onPress={() => setMinute((m) => (m + 1) % 60)} accessibilityRole="button" accessibilityLabel="One minute later" style={[rs.backBtn, { backgroundColor: t.inputBg }]}>
                  <Plus size={16} color={t.textPrimary} />
                </TouchableOpacity>
              </>
            ) : (
              <Text style={{ fontSize: 13, color: t.textSecondary }}>Choose the hour, then the minutes</Text>
            )}
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <TouchableOpacity onPress={onCancel} accessibilityRole="button" style={[rs.secondaryBtn, { flex: 1, borderColor: t.border }]}>
              <Text style={[rs.secondaryBtnText, { color: t.textPrimary }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onConfirm(time)}
              accessibilityRole="button"
              accessibilityLabel={`Confirm ${formatTimeValue(time)}`}
              style={[rs.primaryBtn, { flex: 1, backgroundColor: t.brand }]}
            >
              <Text style={rs.primaryBtnText}>Confirm</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
