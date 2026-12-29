import { create } from 'zustand';
import { CompanySettingKey, LogoKind, PendingLogo, SettingsSectionId } from '../models/CompanySettingsTypes';
import { SettingsSection } from '../constants';

type FieldDraft = Partial<Record<CompanySettingKey, string>>;
type LogoDraft = Record<LogoKind, PendingLogo | null>;

interface CompanySettingsDraftState {
  /** Tenant the drafts belong to — drafts are dropped when the workspace changes. */
  scope: string | null;
  fields: FieldDraft;
  logos: LogoDraft;
  /** A save was attempted on this section, so show every field error (not only touched ones). */
  submitted: Partial<Record<SettingsSectionId, boolean>>;
  /** Edit mode: the section where "Edit" was tapped (the first step of the form), or null when only viewing. */
  editEntry: SettingsSectionId | null;

  startEditing: (section: SettingsSectionId) => void;
  stopEditing: () => void;
  ensureScope: (scope: string) => void;
  setField: (key: CompanySettingKey, value: string) => void;
  setLogo: (kind: LogoKind, logo: PendingLogo | null) => void;
  setSubmitted: (section: SettingsSectionId, value: boolean) => void;
  /** Drop the unsaved edits of one section (after a save or a discard). Other sections keep theirs. */
  clearSection: (section: SettingsSection) => void;
  clearAll: () => void;
}

const EMPTY_LOGOS: LogoDraft = { company: null, collapsed: null };

/**
 * Unsaved edits for the System Settings screens. Living outside the screens means a draft survives
 * re-renders, refetches and moving between sections (e.g. fixing a field on another screen that blocked
 * the save) until it is saved or discarded.
 */
export const useCompanySettingsDraftStore = create<CompanySettingsDraftState>((set, get) => ({
  scope: null,
  fields: {},
  logos: EMPTY_LOGOS,
  submitted: {},
  editEntry: null,

  startEditing: (section) => set((s) => ({ editEntry: s.editEntry ?? section })),
  stopEditing: () => set({ editEntry: null }),

  ensureScope: (scope) => {
    if (get().scope !== scope) set({ scope, fields: {}, logos: EMPTY_LOGOS, submitted: {}, editEntry: null });
  },

  setField: (key, value) => set((s) => ({ fields: { ...s.fields, [key]: value } })),

  setLogo: (kind, logo) => set((s) => ({ logos: { ...s.logos, [kind]: logo } })),

  setSubmitted: (section, value) => set((s) => ({ submitted: { ...s.submitted, [section]: value } })),

  clearSection: (section) =>
    set((s) => {
      const fields = { ...s.fields };
      section.fields.forEach((key) => delete fields[key]);
      return {
        fields,
        logos: section.id === 'branding' ? EMPTY_LOGOS : s.logos,
        submitted: { ...s.submitted, [section.id]: false },
      };
    }),

  clearAll: () => set({ fields: {}, logos: EMPTY_LOGOS, submitted: {} }),
}));
