import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Check, ChevronDown } from 'lucide-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { getAdminTheme } from '../../theme/adminTheme';

export interface SelectOption {
  value: string;
  label: string;
}

export function FormLabel({ text, required }: { text: string; required?: boolean }) {
  const t = getAdminTheme(useTheme().isDark);
  return (
    <Text style={[styles.label, { color: t.textSecondary }]}>
      {text}
      {required ? <Text style={styles.error}> *</Text> : null}
    </Text>
  );
}

export function FormError({ text }: { text?: string }) {
  return text ? <Text style={[styles.error, styles.note]}>{text}</Text> : null;
}

/** Dropdown inside a form. The parent keeps which one is open, so only one is open at a time. */
export function FormSelect({ label, required, value, options, placeholder, open, onToggle, onChange, error, hint }: {
  label: string; required?: boolean; value: string; options: SelectOption[]; placeholder: string;
  open: boolean; onToggle: () => void; onChange: (value: string) => void; error?: string; hint?: string;
}) {
  const t = getAdminTheme(useTheme().isDark);
  const text = value ? options.find((item) => item.value === value)?.label ?? value : '';
  return (
    <View>
      <FormLabel text={label} required={required} />
      <TouchableOpacity
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${text || 'not set'}`}
        accessibilityState={{ expanded: open }}
        style={[styles.trigger, { backgroundColor: t.inputBg, borderColor: error ? '#ef4444' : t.border }]}
      >
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: text ? t.textPrimary : t.textMuted }}>
          {text || placeholder}
        </Text>
        <ChevronDown size={16} color={t.textSecondary} />
      </TouchableOpacity>
      {open && (
        <ScrollView
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          style={[styles.list, { backgroundColor: t.cardBg, borderColor: t.border }]}
        >
          {options.map((item) => (
            <TouchableOpacity
              key={item.value}
              onPress={() => onChange(item.value)}
              style={[styles.option, { borderBottomColor: t.border }]}
            >
              <Text style={{ flex: 1, fontSize: 14, color: t.textPrimary }}>{item.label}</Text>
              {item.value === value ? <Check size={16} color={t.textPrimary} /> : null}
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
      <FormError text={error} />
      {hint && !error ? <Text style={[styles.note, { color: t.textMuted }]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', marginTop: 12, marginBottom: 6 },
  error: { color: '#ef4444' },
  note: { fontSize: 12, marginTop: 4 },
  trigger: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1,
  },
  list: { maxHeight: 200, marginTop: 4, borderRadius: 10, borderWidth: 1 },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth },
});
