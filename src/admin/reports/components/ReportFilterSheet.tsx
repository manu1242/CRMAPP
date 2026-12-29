import React, { useMemo, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Check, Search } from 'lucide-react-native';
import { PERIOD_LABELS, REPORT_STRINGS, TONES } from '../constants';
import { QuickRange, ReportFilterValues } from '../models/ReportTypes';
import { istTodayIso, periodOptions, quickRangeFilters, selectedPeriod } from '../utils/reportCalculations';
import { DateFieldButton, DatePickerModal } from './DatePickerModal';
import { Badge, BottomSheet, SheetButtons, useReportTheme } from './ReportKit';
import { rs } from './reportStyles';

export interface FilterAgentOption {
  id: number;
  name: string;
  leadCount?: number;
  isActive?: boolean;
  isNew?: boolean;
}

export interface ReportFilterOptions {
  periods: string[];
  /** Omit to hide the filter. */
  agents?: FilterAgentOption[];
  sources?: string[];
  stages?: string[];
  properties?: { id: number; name: string }[];
  leadStatuses?: string[];
  /** Agent matrix: preset minutes + the web's "Custom" (minutes / hours). */
  slaOptions?: number[];
  eventTypes?: string[];
  search?: boolean;
  /** Earliest selectable custom date (lead timeline: lead creation). */
  minDate?: string;
}

/* ── Small building blocks ───────────────────────────────────────────────────────────────── */

function Label({ text }: { text: string }) {
  const { t } = useReportTheme();
  return <Text style={[rs.fieldLabel, { color: t.textPrimary }]}>{text}</Text>;
}

function Pill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { t } = useReportTheme();
  return (
    <TouchableOpacity onPress={onPress} style={[rs.chip, { backgroundColor: on ? t.textPrimary : t.inputBg, borderColor: on ? t.textPrimary : t.inputBg }]}>
      <Text style={[rs.chipText, { color: on ? t.primaryBg : t.textSecondary }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function PillGroup<T extends string>({
  allLabel,
  values,
  value,
  onChange,
  labelOf = (v: T) => v,
}: {
  allLabel?: string;
  values: T[];
  value?: T;
  onChange: (v?: T) => void;
  labelOf?: (v: T) => string;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {allLabel ? <Pill label={allLabel} on={value == null} onPress={() => onChange(undefined)} /> : null}
      {values.map((v) => (
        <Pill key={v} label={labelOf(v)} on={value === v} onPress={() => onChange(v)} />
      ))}
    </View>
  );
}

export function Option({ label, on, onPress, right }: { label: string; on: boolean; onPress: () => void; right?: React.ReactNode }) {
  const { t } = useReportTheme();
  return (
    <TouchableOpacity onPress={onPress} style={[rs.option, { backgroundColor: on ? t.badgeBg : t.inputBg }]}>
      <Text style={{ flex: 1, fontSize: 14, fontWeight: on ? '800' : '600', color: t.textPrimary }} numberOfLines={1}>
        {label}
      </Text>
      {right}
      {on ? <Check size={17} color={t.brand} strokeWidth={3} /> : null}
    </TouchableOpacity>
  );
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const { t } = useReportTheme();
  return (
    <View style={[rs.search, { flex: 0, backgroundColor: t.inputBg, borderColor: t.inputBg, marginBottom: 8 }]}>
      <Search size={16} color={t.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={t.textMuted}
        style={[rs.searchInput, { color: t.textPrimary }]}
        autoCorrect={false}
      />
    </View>
  );
}

/* ── Filter sheet ────────────────────────────────────────────────────────────────────────── */

/** Web filters for one report. Edits stay a draft until Apply; Reset restores the web defaults. */
export function ReportFilterSheet({
  visible,
  value,
  defaults,
  options,
  onApply,
  onClose,
}: {
  visible: boolean;
  value: ReportFilterValues;
  defaults: ReportFilterValues;
  options: ReportFilterOptions;
  onApply: (value: ReportFilterValues) => void;
  onClose: () => void;
}) {
  const { t } = useReportTheme();
  const [draft, setDraft] = useState<ReportFilterValues>(value);
  const [agentQuery, setAgentQuery] = useState('');
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [customSla, setCustomSla] = useState(false);
  const [slaText, setSlaText] = useState('');

  const handleShow = () => {
    setDraft(value);
    setAgentQuery('');
    setError(null);
    const isCustom = value.slaValue != null || (!!options.slaOptions && value.slaMinutes != null && !options.slaOptions.includes(value.slaMinutes));
    setCustomSla(isCustom);
    setSlaText(isCustom ? String(value.slaValue ?? value.slaMinutes ?? '') : '');
  };

  const set = (patch: Partial<ReportFilterValues>) => {
    setError(null);
    setDraft((d) => ({ ...d, ...patch }));
  };

  const agents = useMemo(() => {
    const q = agentQuery.trim().toLowerCase();
    const list = options.agents ?? [];
    return q ? list.filter((a) => a.name.toLowerCase().includes(q)) : list;
  }, [options.agents, agentQuery]);

  const apply = () => {
    let next: ReportFilterValues = { ...draft };
    // Web CreateFilter only honours a custom range when both dates are present.
    if (next.period === 'custom' && (!next.from || !next.to)) {
      setError('Pick a start and an end date.');
      return;
    }
    if (customSla) {
      const amount = Number(slaText);
      const unit = next.slaUnit ?? 'minutes';
      const max = unit === 'hours' ? 24 : 1440;
      // Same rule as the web: "Custom response SLA must be 1–1440 minutes or 1–24 hours."
      if (!Number.isInteger(amount) || amount < 1 || amount > max) {
        setError(`SLA must be 1–${max} ${unit}.`);
        return;
      }
      next = { ...next, slaUnit: unit, slaValue: amount, slaMinutes: unit === 'hours' ? amount * 60 : amount };
    } else if (options.slaOptions) {
      next = { ...next, slaUnit: undefined, slaValue: undefined };
    }
    onApply(next);
  };

  return (
    <BottomSheet
      visible={visible}
      title={REPORT_STRINGS.filters}
      onClose={onClose}
      onShow={handleShow}
      footer={
        <View style={{ gap: 10 }}>
          {error ? <Text style={{ color: TONES.red, fontSize: 12.5, fontWeight: '600' }}>{error}</Text> : null}
          <SheetButtons
            onReset={() => {
              setError(null);
              setCustomSla(false);
              setSlaText('');
              setDraft({ ...defaults });
            }}
            onApply={apply}
          />
        </View>
      }
    >
      <Label text="Period" />
      <PillGroup
        values={periodOptions(options.periods)}
        value={selectedPeriod(draft)}
        labelOf={(p) => PERIOD_LABELS[p] ?? p}
        onChange={(p) => {
          if (!p) return;
          if (p === '7d' || p === '30d') set(quickRangeFilters(p as QuickRange));
          // Custom keeps the current dates as a starting point; any other web period clears them.
          else set({ period: p, chip: undefined, ...(p === 'custom' ? {} : { from: undefined, to: undefined }) });
        }}
      />
      {draft.period === 'custom' && !draft.chip ? (
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <DateFieldButton t={t} label="From" value={draft.from} highlighted onPress={() => setPicker('from')} />
          <DateFieldButton t={t} label="To" value={draft.to} highlighted onPress={() => setPicker('to')} />
        </View>
      ) : null}

      {options.search ? (
        <>
          <Label text="Search" />
          <SearchField value={draft.search ?? ''} onChange={(v) => set({ search: v.slice(0, 200) || undefined })} placeholder="Name, phone, property…" />
        </>
      ) : null}

      {options.slaOptions?.length ? (
        <>
          <Label text="Response SLA" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {options.slaOptions.map((m) => (
              <Pill
                key={m}
                label={m >= 60 ? `${m / 60}h` : `${m}m`}
                on={!customSla && draft.slaMinutes === m}
                onPress={() => {
                  setCustomSla(false);
                  set({ slaMinutes: m });
                }}
              />
            ))}
            <Pill label="Custom" on={customSla} onPress={() => setCustomSla(true)} />
          </View>
          {customSla ? (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <View style={[rs.search, { backgroundColor: t.inputBg, borderColor: t.inputBg }]}>
                <TextInput
                  value={slaText}
                  onChangeText={(v) => setSlaText(v.replace(/[^0-9]/g, '').slice(0, 4))}
                  keyboardType="number-pad"
                  placeholder="Value"
                  placeholderTextColor={t.textMuted}
                  style={[rs.searchInput, { color: t.textPrimary }]}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['minutes', 'hours'] as const).map((unit) => (
                  <Pill key={unit} label={unit === 'minutes' ? 'Min' : 'Hours'} on={(draft.slaUnit ?? 'minutes') === unit} onPress={() => set({ slaUnit: unit })} />
                ))}
              </View>
            </View>
          ) : null}
        </>
      ) : null}

      {options.eventTypes?.length ? (
        <>
          <Label text="Activity type" />
          <PillGroup allLabel="All" values={options.eventTypes} value={draft.eventType} onChange={(v) => set({ eventType: v })} />
        </>
      ) : null}

      {options.sources ? (
        <>
          <Label text="Source" />
          <PillGroup allLabel="All" values={options.sources} value={draft.source} onChange={(v) => set({ source: v })} />
        </>
      ) : null}

      {options.stages?.length ? (
        <>
          <Label text="Stage" />
          <PillGroup allLabel="All" values={options.stages} value={draft.stage} onChange={(v) => set({ stage: v })} />
        </>
      ) : null}

      {options.leadStatuses?.length ? (
        <>
          <Label text="Status" />
          <PillGroup allLabel="All" values={options.leadStatuses} value={draft.leadStatus} onChange={(v) => set({ leadStatus: v })} />
        </>
      ) : null}

      {options.properties?.length ? (
        <>
          <Label text="Project" />
          <Option label="All projects" on={draft.propertyId == null} onPress={() => set({ propertyId: undefined })} />
          {options.properties.map((p) => (
            <Option key={p.id} label={p.name} on={draft.propertyId === p.id} onPress={() => set({ propertyId: p.id })} />
          ))}
        </>
      ) : null}

      {options.agents ? (
        <>
          <Label text="Agent" />
          {options.agents.length > 6 ? <SearchField value={agentQuery} onChange={setAgentQuery} placeholder="Search agents" /> : null}
          <Option label="All agents" on={draft.agentId == null} onPress={() => set({ agentId: undefined })} />
          {agents.map((a) => (
            <Option
              key={a.id}
              label={a.name}
              on={draft.agentId === a.id}
              onPress={() => set({ agentId: a.id })}
              right={
                <View style={[rs.rowCenter, { gap: 6 }]}>
                  {a.isNew ? <Badge text="New" color={TONES.blue} /> : null}
                  {a.isActive === false ? <Badge text="Inactive" color={TONES.red} /> : null}
                  {a.leadCount != null ? <Text style={{ fontSize: 12, fontWeight: '700', color: t.textMuted }}>{a.leadCount}</Text> : null}
                </View>
              }
            />
          ))}
          {agents.length === 0 && !!agentQuery ? (
            <Text style={{ textAlign: 'center', color: t.textMuted, fontSize: 13, paddingVertical: 12 }}>No agents found</Text>
          ) : null}
        </>
      ) : null}
      <View style={{ height: 8 }} />

      <DatePickerModal
        t={t}
        visible={picker !== null}
        title={picker === 'to' ? 'To' : 'From'}
        value={picker ? draft[picker] : undefined}
        maxDate={istTodayIso()}
        minDate={options.minDate}
        onCancel={() => setPicker(null)}
        onConfirm={(iso) => {
          if (picker) set({ [picker]: iso, chip: undefined } as Partial<ReportFilterValues>);
          setPicker(null);
        }}
      />
    </BottomSheet>
  );
}
