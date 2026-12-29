import React, { useState } from 'react';
import { StyleProp, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import { Calendar, Clock, X } from 'lucide-react-native';
import { useTheme } from '../contexts/ThemeContext';
import { getAdminTheme } from '../theme/adminTheme';
import { DatePickerModal } from '../admin/reports/components/DatePickerModal';
import { TimePickerModal } from './TimePickerModal';
import { formatDateValue, formatTimeValue, nowInCrm } from '../utils/crmDateTime';

interface FieldProps {
  /** "yyyy-MM-dd" for DateField, "HH:mm" for TimeField; empty = nothing chosen. */
  value?: string | null;
  onChange: (value: string) => void;
  /** Used as the picker's title and for screen readers, e.g. "Payment date". */
  label: string;
  placeholder?: string;
  disabled?: boolean;
  /** Shows an × that empties the field (optional dates, filters). */
  clearable?: boolean;
  /** Size and colours to match the inputs around it. */
  style?: StyleProp<ViewStyle>;
}

function FieldButton({ icon: Icon, text, placeholder, label, disabled, onPress, onClear, style }: {
  icon: typeof Calendar; text: string; placeholder: string; label: string; disabled?: boolean;
  onPress: () => void; onClear?: () => void; style?: StyleProp<ViewStyle>;
}) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${text || 'not set'}`}
      accessibilityState={{ disabled }}
      style={[
        {
          flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12,
          borderRadius: 10, borderWidth: 1, borderColor: t.border, backgroundColor: t.inputBg, opacity: disabled ? 0.6 : 1,
        },
        style,
      ]}
    >
      <Icon size={16} color={t.textSecondary} />
      <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: text ? '600' : '400', color: text ? t.textPrimary : t.textMuted }}>
        {text || placeholder}
      </Text>
      {onClear && text ? (
        <TouchableOpacity onPress={onClear} hitSlop={14} accessibilityRole="button" accessibilityLabel={`Clear ${label.toLowerCase()}`}>
          <X size={15} color={t.textSecondary} />
        </TouchableOpacity>
      ) : null}
    </TouchableOpacity>
  );
}

/** Date input: shows "24 Dec 2026", opens the calendar, gives back "yyyy-MM-dd". */
export function DateField({ value, onChange, label, placeholder = 'Select date', disabled, clearable, style, minDate, maxDate }:
  FieldProps & { minDate?: string; maxDate?: string }) {
  const { isDark } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <FieldButton
        icon={Calendar} text={formatDateValue(value)} placeholder={placeholder} label={label} disabled={disabled}
        onPress={() => setOpen(true)} onClear={clearable ? () => onChange('') : undefined} style={style}
      />
      <DatePickerModal
        t={getAdminTheme(isDark)} visible={open} title={label} confirmLabel="Confirm"
        value={value || nowInCrm().date} minDate={minDate} maxDate={maxDate}
        onConfirm={(date) => { setOpen(false); onChange(date); }} onCancel={() => setOpen(false)}
      />
    </>
  );
}

/** Time input: shows "04:30 PM", opens the clock, gives back "HH:mm". */
export function TimeField({ value, onChange, label, placeholder = 'Select time', disabled, clearable, style }: FieldProps) {
  const { isDark } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <FieldButton
        icon={Clock} text={formatTimeValue(value)} placeholder={placeholder} label={label} disabled={disabled}
        onPress={() => setOpen(true)} onClear={clearable ? () => onChange('') : undefined} style={style}
      />
      <TimePickerModal
        t={getAdminTheme(isDark)} visible={open} title={label} value={value}
        onConfirm={(time) => { setOpen(false); onChange(time); }} onCancel={() => setOpen(false)}
      />
    </>
  );
}

/** Date and time side by side, for follow-ups, site visits and reminders. */
export function DateTimeFields({ date, time, onChange, minDate, disabled }: {
  date: string; time: string; onChange: (date: string, time: string) => void; minDate?: string; disabled?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1.15 }}>
        <DateField label="Date" value={date} minDate={minDate} disabled={disabled} onChange={(d) => onChange(d, time)} />
      </View>
      <View style={{ flex: 1 }}>
        <TimeField label="Time" value={time} disabled={disabled} onChange={(tm) => onChange(date, tm)} />
      </View>
    </View>
  );
}
