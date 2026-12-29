import { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { sectionById, SETTINGS_STRINGS, SettingsSection, visibleSections } from '../constants';
import { CompanySettingKey, CompanySettingValues, LogoKind, PendingLogo, SettingsSectionId } from '../models/CompanySettingsTypes';
import { sectionForServerMessage, validateSection, withDurationUnits } from '../validation';
import { settingsErrorMessage } from '../services/CompanySettingsService';
import { useCompanySettings, useSaveCompanySettings } from './useCompanySettings';
import { useCompanySettingsDraftStore } from '../store/useCompanySettingsDraftStore';

/** Fields of a section whose draft differs from the saved value. */
export function changedFields(section: SettingsSection, saved: CompanySettingValues | undefined, draft: Partial<Record<CompanySettingKey, string>>) {
  const out: Partial<Record<CompanySettingKey, string>> = {};
  section.fields.forEach((key) => {
    if (draft[key] !== undefined && draft[key] !== (saved?.[key] ?? '')) out[key] = draft[key];
  });
  return out;
}

/**
 * Everything a settings screen needs: data, the shared draft (zustand), view / edit mode, live validation,
 * steps and save.
 *
 * View mode (default): values are shown read-only with an Edit icon.
 * Edit mode: the sections of a group form one form in steps — Company profile → Address & location →
 * Brand & logos, and Financial → Attendance → Numbering. Every step ends with Cancel + Next; the last
 * step ends with Cancel + Save changes, which saves the edits of all steps together and stays on the screen.
 */
export function useSettingsSection(sectionId: SettingsSectionId) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const router = useRouter();
  const { bottomSpacing } = useBottomNavSpacing();
  const section = sectionById(sectionId);

  const query = useCompanySettings();
  const save = useSaveCompanySettings();
  const store = useCompanySettingsDraftStore();
  const [blockedBy, setBlockedBy] = useState<{ section: SettingsSection; message: string } | null>(null);

  const saved = query.data?.values;
  // Web hides some cards by role: hidden sections take no part in steps, validation or saving
  const SETTINGS_SECTIONS = useMemo(() => visibleSections(query.data), [query.data]);
  const values = useMemo(() => ({ ...(saved ?? ({} as CompanySettingValues)), ...store.fields }) as CompanySettingValues, [saved, store.fields]);
  const changed = useMemo(() => changedFields(section, saved, store.fields), [section, saved, store.fields]);
  const logos = store.logos;
  const hasPendingLogo = !!logos.company || !!logos.collapsed;
  const isDirty = Object.keys(changed).length > 0 || (section.id === 'branding' && hasPendingLogo);
  // Unsaved edits on any step of the form
  const anyDirty = useMemo(
    () => hasPendingLogo || SETTINGS_SECTIONS.some((s) => Object.keys(changedFields(s, saved, store.fields)).length > 0),
    [hasPendingLogo, saved, store.fields, SETTINGS_SECTIONS]
  );

  const errors = validateSection(section, values);
  const canEdit = !!query.data?.canEdit;
  const editing = canEdit && store.editEntry !== null;
  const readOnly = !editing;
  const submitted = !!store.submitted[section.id];

  // Steps: the sections of this group, in order
  const steps = SETTINGS_SECTIONS.filter((s) => s.group === section.group);
  const stepIndex = steps.findIndex((s) => s.id === section.id);
  const nextSection = steps[stepIndex + 1] ?? null;

  const setField = (key: CompanySettingKey, value: string) => {
    setBlockedBy(null);
    store.setField(key, value);
  };

  const setLogo = (kind: LogoKind, logo: PendingLogo | null) => {
    setBlockedBy(null);
    store.setLogo(kind, logo);
  };

  const startEditing = () => store.startEditing(section.id);

  /** Leave edit mode without saving; go back to the step where Edit was tapped. */
  const cancel = () => {
    const entry = store.editEntry;
    store.clearAll();
    store.stopEditing();
    setBlockedBy(null);
    if (entry && entry !== section.id) router.dismissTo(sectionById(entry).route as any);
  };

  /** Next step — this step must be valid first. */
  const goNext = () => {
    if (!nextSection) return;
    if (Object.keys(errors).length) {
      store.setSubmitted(section.id, true);
      Toast.show({ type: 'error', text1: 'Check the highlighted fields', text2: Object.values(errors)[0] });
      return;
    }
    router.push(nextSection.route as any);
  };

  /** Point the user at the section that blocks the save; its errors show as soon as it opens. */
  const block = (owner: SettingsSection, message: string) => {
    store.setSubmitted(owner.id, true);
    setBlockedBy({ section: owner, message });
  };

  const submit = () => {
    if (save.isPending) return;
    if (!anyDirty) {
      store.stopEditing();
      Toast.show({ type: 'info', text1: SETTINGS_STRINGS.noChanges, text2: 'Nothing was changed.' });
      return;
    }
    store.setSubmitted(section.id, true);
    setBlockedBy(null);
    if (Object.keys(errors).length) {
      Toast.show({ type: 'error', text1: 'Check the highlighted fields', text2: Object.values(errors)[0] });
      return;
    }

    // The web validates the whole form on every save, so check the other sections first (with their
    // unsaved edits applied) instead of letting the server reject this one for a field elsewhere.
    const other = SETTINGS_SECTIONS.find((s) => s.id !== section.id && Object.keys(validateSection(s, values)).length > 0);
    if (other) {
      block(other, Object.values(validateSection(other, values))[0] as string);
      return;
    }

    // Save the edits of every step together
    const fields = withDurationUnits(
      SETTINGS_SECTIONS.reduce<Partial<Record<CompanySettingKey, string>>>(
        (all, s) => ({ ...all, ...changedFields(s, saved, store.fields) }),
        {}
      ),
      values
    );
    const savedSections = SETTINGS_SECTIONS.filter((s) => Object.keys(changedFields(s, saved, store.fields)).length > 0).map((s) => s.title);
    if (hasPendingLogo && !savedSections.includes(sectionById('branding').title)) savedSections.push(sectionById('branding').title);

    save.mutate(
      { fields, companyLogo: logos.company, collapsedLogo: logos.collapsed },
      {
        onSuccess: (res) => {
          store.clearAll();
          store.stopEditing();
          Toast.show({
            type: 'success',
            text1: SETTINGS_STRINGS.saved,
            text2: savedSections.length > 1 ? `Saved: ${savedSections.join(', ')}` : res.message || section.title,
          });
        },
        onError: (err) => {
          const message = settingsErrorMessage(err);
          const owner = sectionForServerMessage(message);
          if (owner && owner.id !== section.id) block(owner, message);
          else Toast.show({ type: 'error', text1: 'Couldn’t save', text2: message });
        },
      }
    );
  };

  return {
    t,
    bottomSpacing,
    section,
    query,
    data: query.data,
    values,
    logos,
    isDirty,
    anyDirty,
    setField,
    setLogo,
    errors,
    submitted,
    canEdit,
    editing,
    readOnly,
    saving: save.isPending,
    nextSection,
    stepIndex,
    stepCount: steps.length,
    startEditing,
    cancel,
    goNext,
    submit,
    blockedBy,
  };
}
