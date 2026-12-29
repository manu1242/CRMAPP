import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, TextInput, ScrollView, ActivityIndicator, Platform, Pressable } from 'react-native';
import {
  X,
  Check,
  FileSpreadsheet,
  FileText,
  Upload,
  Download,
  ListChecks,
  RefreshCw,
  PhoneCall,
  PhoneMissed,
  User,
  ChevronRight,
  BellOff,
} from 'lucide-react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import { apiClient } from '../../api/apiClient';
import { API_ENDPOINTS } from '../../api/endpoints';
import { useTheme } from '../../contexts/ThemeContext';
import { getAdminTheme } from '../../theme/adminTheme';
import type { HandoverAgent } from '../services/LeadActionsService';

/** Plain bottom sheet used by every Leads page action. */
export function Sheet({
  visible,
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: t.cardBg, borderColor: t.border }]} onPress={() => {}}>
          <View style={[styles.header, { borderBottomColor: t.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: t.textPrimary }]} numberOfLines={1}>
                {title}
              </Text>
              {!!subtitle && (
                <Text style={[styles.subtitle, { color: t.textSecondary }]} numberOfLines={2}>
                  {subtitle}
                </Text>
              )}
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Close">
              <X size={20} color={t.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
          {footer ? <View style={[styles.footer, { borderTopColor: t.border }]}>{footer}</View> : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Row({
  icon,
  label,
  hint,
  onPress,
  selected,
  disabled,
  danger,
}: {
  icon?: React.ReactNode;
  label: string;
  hint?: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      style={[
        styles.row,
        { borderColor: selected ? t.brand : t.border, backgroundColor: selected ? (isDark ? '#064e3b' : '#ecfdf5') : t.inputBg, opacity: disabled ? 0.5 : 1 },
      ]}
    >
      {icon}
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color: danger ? '#dc2626' : selected ? t.brand : t.textPrimary }]}>{label}</Text>
        {!!hint && <Text style={[styles.rowHint, { color: t.textSecondary }]}>{hint}</Text>}
      </View>
      {selected ? <Check size={16} color={t.brand} /> : <ChevronRight size={16} color={t.textSecondary} />}
    </TouchableOpacity>
  );
}

function FooterButtons({
  onCancel,
  onConfirm,
  confirmLabel,
  busy,
  disabled,
  danger,
}: {
  onCancel: () => void;
  onConfirm: () => void;
  confirmLabel: string;
  busy?: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <TouchableOpacity onPress={onCancel} style={[styles.btn, { borderColor: t.border, borderWidth: 1 }]}>
        <Text style={{ color: t.textSecondary, fontWeight: '600', fontSize: 13 }}>Cancel</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={onConfirm}
        disabled={busy || disabled}
        style={[styles.btn, { flex: 1, backgroundColor: danger ? '#dc2626' : t.brand, opacity: busy || disabled ? 0.6 : 1 }]}
      >
        {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{confirmLabel}</Text>}
      </TouchableOpacity>
    </View>
  );
}

// ── "More" actions (web header: Export · Bulk Upload · Refresh integrations) ──

export function LeadActionsSheet({
  visible,
  onClose,
  canExport,
  canBulkUpload,
  canSelect,
  canSync,
  syncing,
  onSelect,
  onExport,
  onBulkUpload,
  onTemplate,
  onSync,
  onNotificationStages,
}: {
  visible: boolean;
  onClose: () => void;
  canExport: boolean;
  canBulkUpload: boolean;
  canSelect: boolean;
  canSync: boolean;
  syncing: boolean;
  onSelect: () => void;
  onExport: () => void;
  onBulkUpload: () => void;
  onTemplate: () => void;
  onSync: () => void;
  /** Admin only (web "No-notification stages") */
  onNotificationStages?: () => void;
}) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const icon = (I: any, color = t.brand) => <I size={18} color={color} />;
  return (
    <Sheet visible={visible} title="Lead actions" onClose={onClose}>
      <View style={{ gap: 8, paddingBottom: 8 }}>
        {canSelect && <Row icon={icon(ListChecks)} label="Select leads" hint="Pick leads to export or delete together" onPress={onSelect} />}
        {canExport && <Row icon={icon(FileSpreadsheet, '#16a34a')} label="Export leads" hint="Excel or CSV of the leads you are viewing" onPress={onExport} />}
        {canBulkUpload && <Row icon={icon(Upload, '#0284c7')} label="Bulk upload" hint="Add many leads from an Excel (.xlsx) file" onPress={onBulkUpload} />}
        {canBulkUpload && <Row icon={icon(Download, '#0284c7')} label="Download sample file" hint="The Excel template for bulk upload" onPress={onTemplate} />}
        {onNotificationStages && (
          <Row
            icon={icon(BellOff, t.textSecondary)}
            label="Notification stages"
            hint="Stages whose leads send no reminders or alerts"
            onPress={onNotificationStages}
          />
        )}
        {canSync && (
          <Row
            icon={syncing ? <ActivityIndicator size="small" color={t.brand} /> : icon(RefreshCw)}
            label={syncing ? 'Refreshing integrations…' : 'Refresh integrations'}
            hint="Fetch new leads from Facebook and other connected sources"
            onPress={onSync}
            disabled={syncing}
          />
        )}
      </View>
    </Sheet>
  );
}

// ── Export (web export modal: Excel / CSV, all filtered or selected) ──

export function ExportSheet({
  visible,
  onClose,
  selectedCount,
  totalCount,
  busy,
  onExport,
  canExportAll = false,
  unsupportedFilters = [],
}: {
  visible: boolean;
  onClose: () => void;
  selectedCount: number;
  totalCount: number;
  busy: boolean;
  onExport: (format: 'excel' | 'csv', scope: ExportScope, includeSuppressedStages: boolean) => void;
  /** Web 070d3a0 "Export all leads" (with or without no-notification stages) */
  canExportAll?: boolean;
  /** Active filters the export can't apply: "this view" is then unavailable (the file would not match the list) */
  unsupportedFilters?: string[];
}) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const viewBlocked = unsupportedFilters.length > 0;
  const defaultScope: ExportScope = selectedCount > 0 ? 'selected' : viewBlocked && canExportAll ? 'all' : 'view';
  const [scope, setScope] = useState<ExportScope>(defaultScope);
  const [includeSuppressed, setIncludeSuppressed] = useState(false);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setScope(defaultScope);
      setIncludeSuppressed(false);
    }
  }

  const counts = useQuery({
    queryKey: ['leadExportCounts'],
    queryFn: async () => {
      const res: any = await apiClient.get(`${API_ENDPOINTS.LEADS.EXPORT}/counts`);
      const d = res?.data ?? {};
      return { total: Number(d.total ?? 0), withoutSuppressedStages: Number(d.withoutSuppressedStages ?? 0) };
    },
    enabled: visible && canExportAll,
    staleTime: 60 * 1000,
    retry: false,
  });
  const allCount = counts.data ? (includeSuppressed ? counts.data.total : counts.data.withoutSuppressedStages) : null;

  return (
    <Sheet visible={visible} title="Export leads" subtitle="Choose which leads and the file type" onClose={onClose}>
      <Text style={[styles.section, { color: t.textSecondary }]}>LEADS</Text>
      <View style={{ gap: 8 }}>
        <Row label={`Leads in this view (${totalCount})`} hint={viewBlocked ? `Remove the ${unsupportedFilters.join(', ')} filter first: it can't be used in an export` : 'Uses your current search and filters'}
          disabled={viewBlocked}
          selected={scope === 'view'}
          onPress={() => setScope('view')} />
        <Row
          label={`Selected leads (${selectedCount})`}
          hint={selectedCount ? undefined : 'Select leads first (Lead actions → Select leads)'}
          selected={scope === 'selected'}
          disabled={!selectedCount}
          onPress={() => setScope('selected')}
        />
        {canExportAll && (
          <Row
            label={`All leads${allCount !== null ? ` (${allCount})` : ''}`}
            hint="Every lead you can see, ignoring filters"
            selected={scope === 'all'}
            onPress={() => setScope('all')}
          />
        )}
        {canExportAll && scope === 'all' && (
          <Row
            icon={<Check size={16} color={includeSuppressed ? t.textPrimary : 'transparent'} />}
            label="Include no-notification stages"
            hint="Also export Junk, Dummy Lead, No Requirement and other muted stages"
            selected={includeSuppressed}
            onPress={() => setIncludeSuppressed((v) => !v)}
          />
        )}
      </View>
      <Text style={[styles.section, { color: t.textSecondary, marginTop: 16 }]}>FILE TYPE</Text>
      <View style={{ flexDirection: 'row', gap: 10, paddingBottom: 8 }}>
        <TouchableOpacity
          disabled={busy || (scope === 'view' && viewBlocked)}
          onPress={() => onExport('excel', scope, includeSuppressed)}
          style={[styles.fileBtn, { borderColor: '#16a34a' }]}
        >
          <FileSpreadsheet size={20} color="#16a34a" />
          <Text style={[styles.fileBtnText, { color: '#16a34a' }]}>Excel (.xlsx)</Text>
        </TouchableOpacity>
        <TouchableOpacity disabled={busy || (scope === 'view' && viewBlocked)} onPress={() => onExport('csv', scope, includeSuppressed)} style={[styles.fileBtn, { borderColor: '#0284c7' }]}>
          <FileText size={20} color="#0284c7" />
          <Text style={[styles.fileBtnText, { color: '#0284c7' }]}>CSV</Text>
        </TouchableOpacity>
      </View>
      {busy && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
          <ActivityIndicator size="small" color={t.brand} />
          <Text style={{ color: t.textSecondary, fontSize: 12.5 }}>Preparing your file…</Text>
        </View>
      )}
    </Sheet>
  );
}

export type ExportScope = 'view' | 'selected' | 'all';

// ── No-notification stages (web Leads page, Admin) ──

export function NotificationStagesSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);

  const query = useQuery({
    queryKey: ['leadNotificationStages'],
    queryFn: async () => {
      const res: any = await apiClient.get(API_ENDPOINTS.LEAD_ACTIONS.NOTIFICATION_STAGES);
      const d = res?.data ?? {};
      return {
        canManage: !!d.canManage,
        availableStages: (d.availableStages ?? []) as string[],
        selectedStages: (d.selectedStages ?? []) as string[],
        fixedStages: (d.fixedStages ?? []) as string[],
      };
    },
    enabled: visible,
  });
  const data = query.data;
  const selected = picked ?? data?.selectedStages ?? [];

  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setPicked(null);
  }

  const toggle = (stage: string) =>
    setPicked(selected.includes(stage) ? selected.filter((s) => s !== stage) : [...selected, stage]);

  const save = async () => {
    setSaving(true);
    try {
      const res: any = await apiClient.post(API_ENDPOINTS.LEAD_ACTIONS.NOTIFICATION_STAGES, { stages: selected });
      if (res && res.success === false) throw new Error(res.message);
      Toast.show({ type: 'success', text1: 'Notification stages saved' });
      queryClient.invalidateQueries({ queryKey: ['leadNotificationStages'] });
      queryClient.invalidateQueries({ queryKey: ['leadExportCounts'] });
      onClose();
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'Not saved', text2: err?.response?.data?.message || err?.message || 'Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      title="Notification stages"
      subtitle="Leads in these stages send no follow-up reminders or alerts"
      onClose={onClose}
      footer={
        data?.canManage ? (
          <FooterButtons onCancel={onClose} onConfirm={save} confirmLabel="Save stages" busy={saving} />
        ) : undefined
      }
    >
      {query.isLoading ? (
        <ActivityIndicator style={{ marginVertical: 20 }} color={t.textSecondary} />
      ) : !data ? (
        <Text style={{ color: t.textSecondary, fontSize: 13, paddingVertical: 12 }}>Couldn’t load the stages.</Text>
      ) : (
        <View style={{ gap: 8, paddingBottom: 8 }}>
          {data.fixedStages.length > 0 && (
            <Text style={{ fontSize: 12, color: t.textSecondary }}>
              Always muted: {data.fixedStages.join(', ')}
            </Text>
          )}
          {data.availableStages.map((stage) => (
            <Row
              key={stage}
              icon={<Check size={16} color={selected.includes(stage) ? t.textPrimary : 'transparent'} />}
              label={stage}
              selected={selected.includes(stage)}
              disabled={!data.canManage}
              onPress={() => toggle(stage)}
            />
          ))}
        </View>
      )}
    </Sheet>
  );
}

// ── Call outcome (web lead drawer: "Save outcome") ──

export function CallOutcomeSheet({
  visible,
  leadName,
  outcomes,
  busy,
  onClose,
  onSave,
}: {
  visible: boolean;
  leadName: string;
  outcomes: string[];
  busy: boolean;
  onClose: () => void;
  onSave: (outcome: string, details: string) => void;
}) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const [outcome, setOutcome] = useState('');
  const [details, setDetails] = useState('');
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setOutcome('');
      setDetails('');
    }
  }
  const list = outcomes.length ? outcomes : ['Call initiated', 'Call not picked'];

  return (
    <Sheet
      visible={visible}
      title="How did the call go?"
      subtitle={`Saved to ${leadName}'s activity history`}
      onClose={onClose}
      footer={<FooterButtons onCancel={onClose} onConfirm={() => onSave(outcome, details)} confirmLabel="Save outcome" busy={busy} disabled={!outcome} />}
    >
      <View style={{ gap: 8 }}>
        {list.map((o) => (
          <Row
            key={o}
            icon={/not picked/i.test(o) ? <PhoneMissed size={18} color="#dc2626" /> : <PhoneCall size={18} color="#16a34a" />}
            label={/not picked/i.test(o) ? 'Not picked up' : 'Spoke / call connected'}
            hint={o}
            selected={outcome === o}
            onPress={() => setOutcome(o)}
          />
        ))}
      </View>
      <Text style={[styles.section, { color: t.textSecondary, marginTop: 14 }]}>NOTES (OPTIONAL)</Text>
      <TextInput
        value={details}
        onChangeText={setDetails}
        maxLength={500}
        multiline
        placeholder="e.g. Asked to call back on Monday"
        placeholderTextColor={t.textSecondary}
        style={[styles.input, { color: t.textPrimary, borderColor: t.border, backgroundColor: t.inputBg }]}
      />
      <Text style={{ fontSize: 11, color: t.textSecondary, textAlign: 'right', marginTop: 4, marginBottom: 6 }}>{details.length}/500</Text>
    </Sheet>
  );
}

// ── Lead registration status (web "Change lead registration status") ──

export function RegistrationSheet({
  visible,
  leadName,
  current,
  statuses,
  busy,
  onClose,
  onSave,
}: {
  visible: boolean;
  leadName: string;
  current: string;
  statuses: string[];
  busy: boolean;
  onClose: () => void;
  onSave: (status: string) => void;
}) {
  const [value, setValue] = useState(current);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setValue(current);
  }
  return (
    <Sheet
      visible={visible}
      title="Lead registration"
      subtitle={leadName}
      onClose={onClose}
      footer={<FooterButtons onCancel={onClose} onConfirm={() => onSave(value)} confirmLabel="Save status" busy={busy} disabled={!value || value === current} />}
    >
      <View style={{ gap: 8, paddingBottom: 6 }}>
        {statuses.map((s) => (
          <Row key={s} label={s} selected={value === s} onPress={() => setValue(s)} />
        ))}
      </View>
    </Sheet>
  );
}

// ── Assign a Ready-to-Book lead to an agent (web "Assign to Agent", Admin) ──

export function HandoverAgentSheet({
  visible,
  leadName,
  agents,
  loading,
  busy,
  onClose,
  onAssign,
}: {
  visible: boolean;
  leadName: string;
  agents: HandoverAgent[];
  loading: boolean;
  busy: boolean;
  onClose: () => void;
  onAssign: (agent: HandoverAgent) => void;
}) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<HandoverAgent | null>(null);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setQuery('');
      setPicked(null);
    }
  }
  const q = query.trim().toLowerCase();
  const list = q ? agents.filter((a) => a.name.toLowerCase().includes(q)) : agents;

  return (
    <Sheet
      visible={visible}
      title="Assign to agent"
      subtitle={`${leadName} — handed over by the partner`}
      onClose={onClose}
      footer={<FooterButtons onCancel={onClose} onConfirm={() => picked && onAssign(picked)} confirmLabel="Assign" busy={busy} disabled={!picked} />}
    >
      {agents.length > 6 && (
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search agent"
          placeholderTextColor={t.textSecondary}
          style={[styles.input, { minHeight: 42, color: t.textPrimary, borderColor: t.border, backgroundColor: t.inputBg, marginBottom: 10 }]}
        />
      )}
      {loading ? (
        <ActivityIndicator color={t.brand} style={{ paddingVertical: 20 }} />
      ) : list.length === 0 ? (
        <Text style={{ color: t.textSecondary, textAlign: 'center', paddingVertical: 16 }}>No agents found.</Text>
      ) : (
        <View style={{ gap: 8, paddingBottom: 6 }}>
          {list.map((a) => (
            <Row
              key={a.userId}
              icon={<User size={16} color={picked?.userId === a.userId ? t.brand : t.textSecondary} />}
              label={a.name}
              hint={a.role}
              selected={picked?.userId === a.userId}
              onPress={() => setPicked(a)}
            />
          ))}
        </View>
      )}
    </Sheet>
  );
}

// ── Confirm (delete / upload / handover) ──

export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  danger,
  busy,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  return (
    <Sheet
      visible={visible}
      title={title}
      onClose={onClose}
      footer={<FooterButtons onCancel={onClose} onConfirm={onConfirm} confirmLabel={confirmLabel} busy={busy} danger={danger} />}
    >
      <Text style={{ color: t.textPrimary, fontSize: 14, lineHeight: 20, paddingBottom: 8 }}>{message}</Text>
    </Sheet>
  );
}

// ── Result of a bulk operation (upload summary, auto-assign summary) ──

export function ResultSheet({
  visible,
  title,
  message,
  groups,
  onClose,
}: {
  visible: boolean;
  title: string;
  message: string;
  /** Sections such as "Skipped rows" or one per agent: { heading, lines } */
  groups: { heading: string; lines: string[]; tone?: 'ok' | 'warn' }[];
  onClose: () => void;
}) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  return (
    <Sheet
      visible={visible}
      title={title}
      onClose={onClose}
      footer={
        <TouchableOpacity onPress={onClose} style={[styles.btn, { backgroundColor: t.brand }]}>
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Done</Text>
        </TouchableOpacity>
      }
    >
      <Text style={{ color: t.textPrimary, fontSize: 14, lineHeight: 20, marginBottom: 12 }}>{message}</Text>
      {groups
        .filter((g) => g.lines.length > 0)
        .map((g) => (
          <View key={g.heading} style={{ marginBottom: 14 }}>
            <Text style={[styles.section, { color: g.tone === 'warn' ? '#d97706' : t.textSecondary }]}>
              {g.heading.toUpperCase()} ({g.lines.length})
            </Text>
            {g.lines.map((line, i) => (
              <Text key={`${g.heading}-${i}`} style={{ color: t.textPrimary, fontSize: 13, paddingVertical: 3 }}>
                • {line}
              </Text>
            ))}
          </View>
        ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    maxHeight: '85%',
    paddingBottom: Platform.OS === 'ios' ? 26 : 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1 },
  title: { fontSize: 16, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 2 },
  body: { paddingHorizontal: 18, paddingTop: 14 },
  footer: { paddingHorizontal: 18, paddingTop: 12, borderTopWidth: 1 },
  section: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.5, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  rowLabel: { fontSize: 14, fontWeight: '600' },
  rowHint: { fontSize: 11.5, marginTop: 2 },
  btn: { height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  fileBtn: { flex: 1, borderWidth: 1.5, borderRadius: 12, paddingVertical: 14, alignItems: 'center', gap: 6 },
  fileBtnText: { fontSize: 13, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 80, fontSize: 14, textAlignVertical: 'top' },
});
