import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, X } from 'lucide-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { getAdminTheme } from '../../theme/adminTheme';

export interface FilterSheetOption {
  value: string;
  label: string;
}

export interface FilterSheetSection {
  key: string;
  title: string;
  options: FilterSheetOption[];
  selected: string;
  onSelect: (value: string) => void;
}

/**
 * Bottom sheet holding all of a list screen's filters (opened from the header filter icon).
 * Each section is a row of chips; picking a chip applies it straight away.
 */
export default function FilterSheet({
  visible,
  onClose,
  sections,
  onReset,
  canReset,
  title = 'Filters',
}: {
  visible: boolean;
  onClose: () => void;
  sections: FilterSheetSection[];
  onReset?: () => void;
  /** Enables the Reset button (something differs from the defaults). */
  canReset?: boolean;
  title?: string;
}) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: t.cardBg, paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>
          <View style={[styles.handle, { backgroundColor: t.border }]} />

          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: t.textPrimary }]}>{title}</Text>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: t.inputBg }]}
              accessibilityRole="button"
              accessibilityLabel="Close filters"
              hitSlop={6}
            >
              <X size={17} color={t.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 18, paddingBottom: 4 }} showsVerticalScrollIndicator={false}>
            {sections.map((section) => (
              <View key={section.key}>
                <Text style={[styles.sectionTitle, { color: t.textSecondary }]}>{section.title}</Text>
                <View style={styles.chips}>
                  {section.options.map((opt) => {
                    const selected = section.selected.toLowerCase() === opt.value.toLowerCase();
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        onPress={() => section.onSelect(opt.value)}
                        activeOpacity={0.75}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: selected ? t.textPrimary : t.inputBg,
                            borderColor: selected ? t.textPrimary : t.border,
                          },
                        ]}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                      >
                        {selected ? <Check size={13} color={t.primaryBg} /> : null}
                        <Text style={[styles.chipText, { color: selected ? t.primaryBg : t.textPrimary, fontWeight: selected ? '700' : '600' }]}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ))}
          </ScrollView>

          <View style={styles.footer}>
            {onReset ? (
              <TouchableOpacity
                onPress={onReset}
                disabled={!canReset}
                style={[styles.footerBtn, { borderColor: t.border, borderWidth: 1, opacity: canReset ? 1 : 0.45 }]}
                accessibilityRole="button"
              >
                <Text style={[styles.footerText, { color: t.textPrimary }]}>Reset</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={onClose} style={[styles.footerBtn, { flex: 2, backgroundColor: t.brand }]} accessibilityRole="button">
              <Text style={[styles.footerText, { color: '#ffffff' }]}>Done</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 10 },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  title: { fontSize: 18, fontWeight: '800' },
  closeBtn: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1 },
  chipText: { fontSize: 13 },
  footer: { flexDirection: 'row', gap: 10, marginTop: 18 },
  footerBtn: { flex: 1, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  footerText: { fontSize: 15, fontWeight: '700' },
});
