import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  StyleSheet,
  TextInputProps,
} from 'react-native';
import { useNavigation, useRouter } from 'expo-router';
import { ArrowLeft, ChevronRight, Pencil } from 'lucide-react-native';
import { AdminThemeTokens } from '../../../theme/adminTheme';
import { SETTINGS_STRINGS } from '../constants';
import { SettingsSectionId } from '../models/CompanySettingsTypes';
import { useSettingsSection } from '../hooks/useSettingsSection';
import { settingsErrorMessage } from '../services/CompanySettingsService';
import { useCompanySettingsDraftStore } from '../store/useCompanySettingsDraftStore';

export const DANGER = '#dc2626';

type Section = ReturnType<typeof useSettingsSection>;
/** A section whose settings have loaded. */
export type LoadedSection = Section & { data: NonNullable<Section['data']> };

/* ── Plain top bar ────────────────────────────────────────────────────── */

export function SettingsTopBar({
  t,
  title,
  subtitle,
  right,
}: {
  t: AdminThemeTokens;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <View style={[s.topBar, { backgroundColor: t.cardBg, borderBottomColor: t.border }]}>
      <TouchableOpacity onPress={() => router.back()} style={s.backBtn} hitSlop={8} accessibilityLabel="Back">
        <ArrowLeft size={20} color={t.textPrimary} />
      </TouchableOpacity>
      <View style={{ flex: 1 }}>
        <Text style={[s.title, { color: t.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ fontSize: 12, color: t.textSecondary }} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

/* ── Screen frame ─────────────────────────────────────────────────────── */

/**
 * Frame for every settings screen.
 * View mode: saved values with an Edit icon in the top bar.
 * Edit mode: editable fields; the form ends with Cancel + Next (Cancel + Save changes on the last step).
 * Leaving the form with unsaved edits asks first. Saving stays on this screen.
 */
export function SettingsScreen({ sectionId, children }: { sectionId: SettingsSectionId; children: (x: LoadedSection) => React.ReactNode }) {
  const x = useSettingsSection(sectionId);
  const { t, section, canEdit, editing, saving, blockedBy, bottomSpacing, nextSection } = x;
  const router = useRouter();
  const navigation = useNavigation();

  // Going back to an earlier step keeps the edits; leaving the form (from the step where Edit was tapped)
  // with unsaved edits asks first.
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove' as any, (event: any) => {
      const store = useCompanySettingsDraftStore.getState();
      if (store.editEntry === null || store.editEntry !== sectionId) return;
      const hasDrafts = Object.keys(store.fields).length > 0 || !!store.logos.company || !!store.logos.collapsed;
      if (!hasDrafts) {
        store.stopEditing();
        return;
      }
      event.preventDefault();
      Alert.alert(SETTINGS_STRINGS.discardTitle, SETTINGS_STRINGS.discardBody, [
        { text: SETTINGS_STRINGS.keepEditing, style: 'cancel' },
        {
          text: SETTINGS_STRINGS.discard,
          style: 'destructive',
          onPress: () => {
            store.clearAll();
            store.stopEditing();
            navigation.dispatch(event.data.action);
          },
        },
      ]);
    });
    return unsubscribe;
  }, [navigation, sectionId]);

  // Only replace the form with an error when there is nothing to show (a failed background refetch keeps the form).
  if (x.query.isLoading) return <SettingsLoading t={t} />;
  if (!x.data) return <SettingsError t={t} message={settingsErrorMessage(x.query.error)} onRetry={() => x.query.refetch()} />;

  const editButton =
    canEdit && !editing ? (
      <TouchableOpacity
        onPress={x.startEditing}
        style={[s.editBtn, { borderColor: t.border }]}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${section.title}`}
      >
        <Pencil size={15} color={t.brand} />
        <Text style={{ fontSize: 13, fontWeight: '700', color: t.brand }}>Edit</Text>
      </TouchableOpacity>
    ) : editing ? (
      <Text style={{ fontSize: 12, fontWeight: '600', color: t.textSecondary }}>
        Step {x.stepIndex + 1} of {x.stepCount}
      </Text>
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <SettingsTopBar t={t} title={section.title} subtitle={section.subtitle} right={editButton} />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 24 + bottomSpacing }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {!canEdit ? <Text style={{ fontSize: 13, color: t.textSecondary }}>{SETTINGS_STRINGS.readOnly}</Text> : null}

          {blockedBy ? (
            <View style={[s.card, { backgroundColor: t.cardBg, borderColor: DANGER, gap: 4 }]}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }}>{SETTINGS_STRINGS.blockedTitle}</Text>
              <Text style={{ fontSize: 13, color: DANGER }}>{blockedBy.message}</Text>
              <Text style={{ fontSize: 12, color: t.textSecondary }}>{SETTINGS_STRINGS.blockedBody(blockedBy.section.title)}</Text>
              <TouchableOpacity onPress={() => router.push(blockedBy.section.route as any)} style={s.inlineLink} hitSlop={6}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: t.brand }}>{SETTINGS_STRINGS.openSection(blockedBy.section.title)}</Text>
                <ChevronRight size={15} color={t.brand} />
              </TouchableOpacity>
            </View>
          ) : null}

          {children(x as LoadedSection)}

          {/* End of the form: Cancel + Next, or Cancel + Save changes on the last step */}
          {editing ? (
            <View style={s.formActions}>
              <TouchableOpacity
                onPress={x.cancel}
                disabled={saving}
                style={[s.btn, s.btnOutline, { borderColor: t.border, flex: 1 }]}
                accessibilityRole="button"
              >
                <Text style={[s.btnText, { color: t.textPrimary }]}>Cancel</Text>
              </TouchableOpacity>
              {nextSection ? (
                <TouchableOpacity
                  onPress={x.goNext}
                  style={[s.btn, { backgroundColor: t.brand, flex: 1.4 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Next: ${nextSection.title}`}
                >
                  <Text style={[s.btnText, { color: '#fff' }]}>Next</Text>
                  <ChevronRight size={16} color="#fff" />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={x.submit}
                  disabled={saving}
                  style={[s.btn, { backgroundColor: t.brand, flex: 1.4, opacity: saving ? 0.6 : 1 }]}
                  accessibilityRole="button"
                >
                  {saving ? <ActivityIndicator color="#fff" size="small" /> : null}
                  <Text style={[s.btnText, { color: '#fff' }]}>{saving ? SETTINGS_STRINGS.saving : 'Save changes'}</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : null}
          {editing && nextSection ? (
            <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center', marginTop: -6 }}>
              Next: {nextSection.title}. Your changes are saved together on the last step.
            </Text>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/* ── Card ─────────────────────────────────────────────────────────────── */

export function SettingsCard({
  t,
  title,
  description,
  children,
}: {
  t: AdminThemeTokens;
  title?: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={[s.card, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      {title ? <Text style={[s.cardTitle, { color: t.textPrimary }]}>{title}</Text> : null}
      {description ? <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2, lineHeight: 17 }}>{description}</Text> : null}
      <View style={{ gap: 14, marginTop: title || description ? 14 : 0 }}>{children}</View>
    </View>
  );
}

/* ── Field ────────────────────────────────────────────────────────────── */

interface FieldProps extends Omit<TextInputProps, 'value' | 'onChangeText' | 'style'> {
  t: AdminThemeTokens;
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  required?: boolean;
  help?: string;
  error?: string | null;
  /** Show the error even if the field hasn't been touched (after a save attempt). */
  forceError?: boolean;
  prefix?: string;
  suffix?: string;
  readOnly?: boolean;
}

export function SettingsField({
  t,
  label,
  value,
  onChangeText,
  required,
  help,
  error,
  forceError,
  prefix,
  suffix,
  readOnly,
  multiline,
  ...input
}: FieldProps) {
  const [focused, setFocused] = useState(false);
  const [touched, setTouched] = useState(false);
  const showError = !!error && (touched || forceError);
  const borderColor = showError ? DANGER : focused ? t.brand : t.border;

  // View mode: plain label + value (not an input), so it is clear the details can't be typed into
  if (readOnly) {
    const text = (value ?? '').trim();
    return (
      <View style={[s.viewRow, { borderBottomColor: t.border }]}>
        <Text style={[s.viewLabel, { color: t.textSecondary }]}>{label}</Text>
        <Text style={[s.viewValue, { color: text ? t.textPrimary : t.textMuted }]} selectable>
          {text ? `${prefix ? `${prefix} ` : ''}${text}${suffix ? ` ${suffix}` : ''}` : 'Not set'}
        </Text>
      </View>
    );
  }

  return (
    <View>
      <Text style={[s.label, { color: t.textPrimary }]}>
        {label}
        {required ? <Text style={{ color: DANGER }}> *</Text> : null}
      </Text>
      <View style={[s.inputWrap, { borderColor, minHeight: multiline ? 88 : 46, alignItems: multiline ? 'flex-start' : 'center' }]}>
        {prefix ? <Text style={[s.adornment, { color: t.textSecondary }]}>{prefix}</Text> : null}
        <TextInput
          {...input}
          value={value ?? ''}
          onChangeText={onChangeText}
          editable={!readOnly}
          multiline={multiline}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            setTouched(true);
            input.onBlur?.(e);
          }}
          placeholderTextColor={t.textMuted}
          style={[
            s.input,
            { color: readOnly ? t.textSecondary : t.textPrimary, paddingTop: multiline ? 12 : 0, textAlignVertical: multiline ? 'top' : 'center' },
          ]}
        />
        {suffix ? <Text style={[s.adornment, { color: t.textSecondary }]}>{suffix}</Text> : null}
      </View>
      {showError ? (
        <Text style={{ fontSize: 12, color: DANGER, marginTop: 5, lineHeight: 16 }}>{error}</Text>
      ) : help ? (
        <Text style={{ fontSize: 12, color: t.textMuted, marginTop: 5, lineHeight: 16 }}>{help}</Text>
      ) : null}
    </View>
  );
}

/* ── Plain outline button ────────────────────────────────────────────── */

export function SettingsButton({
  t,
  label,
  onPress,
  danger,
  disabled,
  loading,
  flex,
}: {
  t: AdminThemeTokens;
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
  loading?: boolean;
  flex?: boolean;
}) {
  const color = danger ? DANGER : t.textPrimary;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      style={[s.btn, s.btnOutline, { borderColor: danger ? DANGER : t.border, opacity: disabled ? 0.5 : 1 }, flex && { flex: 1 }]}
      accessibilityRole="button"
    >
      {loading ? <ActivityIndicator size="small" color={color} /> : null}
      <Text style={[s.btnText, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

/* ── Loading / error ─────────────────────────────────────────────────── */

export function SettingsLoading({ t }: { t: AdminThemeTokens }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.primaryBg, gap: 10 }}>
      <ActivityIndicator size="large" color={t.brand} />
      <Text style={{ color: t.textSecondary, fontSize: 13 }}>Loading settings…</Text>
    </View>
  );
}

export function SettingsError({ t, message, onRetry }: { t: AdminThemeTokens; message: string; onRetry: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.primaryBg, padding: 24, gap: 8 }}>
      <Text style={{ fontSize: 15, fontWeight: '700', color: t.textPrimary }}>Couldn’t load settings</Text>
      <Text style={{ fontSize: 13, color: t.textSecondary, textAlign: 'center' }}>{message}</Text>
      <SettingsButton t={t} label="Retry" onPress={onRetry} />
    </View>
  );
}

export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700' },
  inlineLink: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 6 },
  card: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  inputWrap: { flexDirection: 'row', borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, gap: 8 },
  input: { flex: 1, fontSize: 15, minHeight: 44, paddingVertical: 0 },
  adornment: { fontSize: 14, fontWeight: '600' },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, height: 36 },
  formActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  viewRow: { paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  viewLabel: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  viewValue: { fontSize: 15, fontWeight: '500', lineHeight: 21 },
  btn: { height: 44, borderRadius: 10, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnOutline: { borderWidth: 1 },
  btnText: { fontSize: 14, fontWeight: '700' },
});
