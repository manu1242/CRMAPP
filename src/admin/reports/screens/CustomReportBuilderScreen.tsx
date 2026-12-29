import React, { useEffect, useMemo, useState } from 'react';
import { Alert, BackHandler, FlatList, RefreshControl, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Toast from 'react-native-toast-message';
import { Check, Database, Pencil, Play, Plus, Save, Table, Trash2 } from 'lucide-react-native';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { exportToCSV } from '../../../Services/exportService';
import { TONES, tint } from '../constants';
import {
  CustomDateRangeMode,
  CustomReportResultTable,
  CustomReportSavedFilters,
  CustomReportSource,
  CustomReportSourceSelection,
  CustomReportSummary,
} from '../models/ReportTypes';
import { useCustomReportBuilder, useDeleteCustomReport, useRunCustomReport, useSaveCustomReport } from '../hooks/useReports';
import { reportErrorMessage } from '../services/ReportsService';
import { formatCount, istTodayIso } from '../utils/reportCalculations';
import {
  BottomSheet,
  DetailList,
  EmptyState,
  ErrorState,
  ListCard,
  ReportHeader,
  ReportSkeleton,
  SectionLabel,
  SheetButtons,
  useReportTheme,
} from '../components/ReportKit';
import { DateFieldButton, DatePickerModal, formatDisplayDate } from '../components/DatePickerModal';
import { rs, shadow } from '../components/reportStyles';

type Mode = 'list' | 'data' | 'fields' | 'filters' | 'results';
/** Selected fields per source, in the order the user ticked them (web keeps Set insertion order). */
type Selection = Record<string, string[]>;

const STEPS: { mode: Mode; label: string }[] = [
  { mode: 'data', label: 'Data' },
  { mode: 'fields', label: 'Fields' },
  { mode: 'filters', label: 'Filters' },
  { mode: 'results', label: 'Result' },
];

/** Web CustomBuilder.cshtml → drawResults() value formatting. */
const displayValue = (value: unknown) => {
  if (value == null || value === '') return '—';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const d = new Date(value);
    return isNaN(d.getTime()) ? value : d.toLocaleString();
  }
  return String(value);
};

const parseConfig = (report: CustomReportSummary): { sources: CustomReportSourceSelection[] | null; filters: CustomReportSavedFilters } => {
  let sources: CustomReportSourceSelection[] | null = null;
  let filters: CustomReportSavedFilters = {};
  try {
    const parsed = JSON.parse(report.columnsJson || '[]');
    if (Array.isArray(parsed) && parsed.every((s) => s && typeof s.sourceId === 'string' && Array.isArray(s.fields))) sources = parsed;
  } catch {
    sources = null;
  }
  try {
    filters = JSON.parse(report.filtersJson || '{}') || {};
  } catch {
    filters = {};
  }
  return { sources, filters };
};

/** Web: Reports → Custom report builder (CustomBuilder / RunCustomReport / SaveCustomReport / DeleteCustomReport). */
export function CustomReportBuilderScreen() {
  const { t, isDark } = useReportTheme();
  const { bottomSpacing } = useBottomNavSpacing();

  const builder = useCustomReportBuilder();
  const runMutation = useRunCustomReport();
  const saveMutation = useSaveCustomReport();
  const deleteMutation = useDeleteCustomReport();
  const catalog = useMemo(() => builder.data?.sources ?? [], [builder.data?.sources]);
  const rowLimit = builder.data?.rowLimit ?? 1000;
  const maxSources = builder.data?.maxSources ?? 11;
  const maxSearch = builder.data?.maxSearchLength ?? 200;

  const [mode, setMode] = useState<Mode>('list');
  const [chosenSources, setChosenSources] = useState<string[]>([]);
  const [selection, setSelection] = useState<Selection>({});
  const [dateMode, setDateMode] = useState<CustomDateRangeMode>('as_of_today');
  const [from, setFrom] = useState<string | undefined>();
  const [to, setTo] = useState<string | undefined>();
  const [search, setSearch] = useState('');
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [editingReportId, setEditingReportId] = useState<number | null>(null);
  const [activeSavedReportId, setActiveSavedReportId] = useState<number | null>(null);
  const [reportName, setReportName] = useState('');
  const [description, setDescription] = useState('');
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [result, setResult] = useState<CustomReportResultTable | null>(null);
  const [record, setRecord] = useState<Record<string, unknown> | null>(null);

  const selectedSources: CustomReportSourceSelection[] = useMemo(
    () => chosenSources.map((sourceId) => ({ sourceId, fields: selection[sourceId] ?? [] })).filter((s) => s.fields.length),
    [chosenSources, selection]
  );
  const columnCount = selectedSources.reduce((sum, s) => sum + s.fields.length, 0);
  const sourceName = (id: string) => catalog.find((s) => s.id === id)?.name ?? id;

  /* ── State helpers ────────────────────────────────────────────────── */

  const resetWorkspace = () => {
    setChosenSources([]);
    setSelection({});
    setDateMode('as_of_today');
    setFrom(undefined);
    setTo(undefined);
    setSearch('');
    setEditingReportId(null);
    setActiveSavedReportId(null);
    setReportName('');
    setDescription('');
    setResult(null);
    setMessage(null);
  };

  const toggleSource = (source: CustomReportSource) => {
    setMessage(null);
    setResult(null);
    setChosenSources((current) => {
      if (current.includes(source.id)) return current.filter((id) => id !== source.id);
      if (current.length >= maxSources) return current;
      return [...current, source.id];
    });
  };

  const toggleField = (sourceId: string, fieldId: string) => {
    setResult(null);
    setMessage(null);
    setSelection((current) => {
      const fields = current[sourceId] ?? [];
      const next = fields.includes(fieldId) ? fields.filter((f) => f !== fieldId) : [...fields, fieldId];
      return { ...current, [sourceId]: next };
    });
  };

  const setAllFields = (source: CustomReportSource, select: boolean) => {
    setResult(null);
    setSelection((current) => ({ ...current, [source.id]: select ? source.fields.map((f) => f.id) : [] }));
  };

  const validateDates = () => {
    if (dateMode === 'custom_range' && (!from || !to || from > to)) {
      setMessage('Enter a valid start and end date for the custom date range.');
      return false;
    }
    return true;
  };

  /* ── Server calls (web RunCustomReport / SaveCustomReport / DeleteCustomReport) ─ */

  const execute = (sources: CustomReportSourceSelection[], savedId: number | null, filters: CustomReportSavedFilters) => {
    setMessage(null);
    runMutation.mutate(
      {
        reportId: savedId,
        sources,
        dateRangeMode: filters.dateRangeMode ?? 'as_of_today',
        from: filters.dateRangeMode === 'custom_range' ? filters.from ?? null : null,
        to: filters.dateRangeMode === 'custom_range' ? filters.to ?? null : null,
        search: filters.search?.trim() || null,
      },
      {
        onSuccess: (res) => {
          setResult(res.data.tables[0] ?? null);
          setMode('results');
        },
        onError: (err) => setMessage(reportErrorMessage(err)),
      }
    );
  };

  const runCurrent = () => {
    if (!selectedSources.length) {
      setMessage('Add at least one data source and select one or more columns for each source.');
      return;
    }
    if (!validateDates()) return;
    execute(selectedSources, activeSavedReportId, { dateRangeMode: dateMode, from, to, search });
  };

  const loadSaved = (report: CustomReportSummary, edit: boolean) => {
    const { sources, filters } = parseConfig(report);
    if (!sources) {
      Toast.show({ type: 'error', text1: 'Invalid report', text2: 'This saved report has invalid configuration and cannot be loaded.' });
      return;
    }
    // Keep only fields that still exist in the catalog (web loadSaved()).
    const next: Selection = {};
    const order: string[] = [];
    sources.forEach((item) => {
      const definition = catalog.find((s) => s.id === item.sourceId);
      if (!definition) return;
      const valid = item.fields.filter((f) => definition.fields.some((c) => c.id === f));
      if (valid.length) {
        next[item.sourceId] = valid;
        order.push(item.sourceId);
      }
    });
    const hasLegacyRange = !!(filters.from || filters.to);
    const savedMode: CustomDateRangeMode = filters.dateRangeMode === 'custom_range' || hasLegacyRange ? 'custom_range' : 'as_of_today';

    resetWorkspace();
    setChosenSources(order);
    setSelection(next);
    setDateMode(savedMode);
    setFrom(filters.from ? filters.from.slice(0, 10) : undefined);
    setTo(filters.to ? filters.to.slice(0, 10) : undefined);
    setSearch(filters.search || '');
    setReportName(report.reportName);
    setDescription(report.description || '');
    setEditingReportId(edit ? report.reportId : null);
    setActiveSavedReportId(edit ? null : report.reportId);

    if (edit) {
      setMode('data');
    } else {
      execute(
        order.map((sourceId) => ({ sourceId, fields: next[sourceId] })),
        report.reportId,
        {
          dateRangeMode: savedMode,
          from: filters.from ? filters.from.slice(0, 10) : null,
          to: filters.to ? filters.to.slice(0, 10) : null,
          search: filters.search,
        }
      );
    }
  };

  const confirmDelete = (report: CustomReportSummary) =>
    Alert.alert('Delete report?', `"${report.reportName}" will be deleted permanently.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          deleteMutation.mutate(report.reportId, {
            onSuccess: () => Toast.show({ type: 'success', text1: 'Saved report deleted.' }),
            onError: (err) => Toast.show({ type: 'error', text1: 'Delete failed', text2: reportErrorMessage(err) }),
          }),
      },
    ]);

  const save = () => {
    const name = saveName.trim();
    if (!name) {
      setMessage('Enter a report name before saving.');
      return;
    }
    if (name.length > 200 || description.length > 500) {
      setMessage('Enter a report name (up to 200 characters) and a description up to 500 characters.');
      return;
    }
    if (!validateDates()) return;
    saveMutation.mutate(
      {
        reportId: editingReportId,
        reportName: name,
        description: description.trim() || null,
        sources: selectedSources,
        dateRangeMode: dateMode,
        from: dateMode === 'custom_range' ? from ?? null : null,
        to: dateMode === 'custom_range' ? to ?? null : null,
        search: search.trim() || null,
      },
      {
        onSuccess: () => {
          Toast.show({ type: 'success', text1: 'Custom report saved.' });
          setSaveOpen(false);
          resetWorkspace();
          setMode('list');
        },
        onError: (err) => Toast.show({ type: 'error', text1: 'Save failed', text2: reportErrorMessage(err) }),
      }
    );
  };

  /** Same CSV as the web exportCsv(): title row, SI.No + column labels, one line per record. */
  const exportCsv = async () => {
    if (!result) return;
    const rows: (string | number)[][] = [
      [result.title],
      ['SI.No', ...result.columns.map((c) => c.label)],
      ...result.rows.map((row, index) => [index + 1, ...result.columns.map((c) => (row[c.id] ?? '') as any)]),
    ];
    await exportToCSV({ data: rows, fileName: (reportName || 'custom-report').replace(/[^\w-]+/g, '_') });
  };

  /* ── Navigation inside the builder ────────────────────────────────── */

  const stepBack = () => {
    if (mode === 'results') setMode(activeSavedReportId && !editingReportId ? 'list' : 'filters');
    else if (mode === 'filters') setMode('fields');
    else if (mode === 'fields') setMode('data');
    else if (mode === 'data') {
      resetWorkspace();
      setMode('list');
    }
  };

  useEffect(() => {
    if (mode === 'list') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      stepBack();
      return true;
    });
    return () => sub.remove();
  });

  const box = [rs.card, { backgroundColor: t.cardBg, borderColor: t.border }, shadow(isDark)];

  /* ── 0. Saved reports ─────────────────────────────────────────────── */
  if (mode === 'list') {
    const saved = builder.data?.savedReports ?? [];
    return (
      <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
        <ReportHeader
          title="Custom Builder"
          right={
            builder.data ? (
              <TouchableOpacity
                onPress={() => {
                  resetWorkspace();
                  setMode('data');
                }}
                style={[rs.backBtn, { backgroundColor: t.brand }]}
                accessibilityLabel="New report"
              >
                <Plus size={20} color="#fff" />
              </TouchableOpacity>
            ) : undefined
          }
        />
        <FlatList
          data={builder.isLoading || builder.isError ? [] : saved}
          keyExtractor={(r) => String(r.reportId)}
          ListHeaderComponent={saved.length ? <View style={{ marginBottom: 12 }}><SectionLabel text={`Saved · ${saved.length}`} /></View> : null}
          renderItem={({ item }) => {
            const { sources } = parseConfig(item);
            return (
              <View style={[box, { gap: 12 }]}>
                <View>
                  <Text style={[rs.listTitle, { color: t.textPrimary }]}>{item.reportName}</Text>
                  <Text style={[rs.listSub, { color: t.textSecondary }]} numberOfLines={1}>
                    {sources ? sources.map((s) => sourceName(s.sourceId)).join(', ') : 'Invalid configuration'}
                  </Text>
                  <Text style={[rs.listSub, { color: t.textMuted }]}>
                    {`${item.resultCount == null ? '—' : formatCount(item.resultCount)} rows · ${item.updatedOn ? formatDisplayDate(item.updatedOn) : '—'}`}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity onPress={() => loadSaved(item, false)} style={[rs.smallBtn, { flex: 1, backgroundColor: t.brand }]}>
                    <Play size={13} color="#fff" />
                    <Text style={[rs.smallBtnText, { color: '#fff' }]}>Run</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => loadSaved(item, true)} style={[rs.smallBtn, { flex: 1, backgroundColor: t.inputBg }]}>
                    <Pencil size={13} color={t.textPrimary} />
                    <Text style={[rs.smallBtnText, { color: t.textPrimary }]}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => confirmDelete(item)} style={[rs.smallBtn, { backgroundColor: tint(TONES.red, 0.12) }]} accessibilityLabel="Delete">
                    <Trash2 size={14} color={TONES.red} />
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            builder.isLoading ? (
              <ReportSkeleton kpis={0} rows={3} chart={false} />
            ) : builder.isError ? (
              <ErrorState message={reportErrorMessage(builder.error)} onRetry={() => builder.refetch()} />
            ) : (
              <EmptyState icon={Database} title="No saved reports" body="Tap + to build one." />
            )
          }
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: bottomSpacing + 24, flexGrow: 1 }}
          refreshControl={<RefreshControl refreshing={builder.isRefetching} onRefresh={() => builder.refetch()} colors={[t.brand]} tintColor={t.brand} />}
        />
        {runMutation.isPending ? <BusyBanner label="Running report…" /> : null}
        {message ? <View style={{ padding: 16 }}><MessageBanner message={message} /></View> : null}
      </View>
    );
  }

  const title = editingReportId ? 'Edit report' : activeSavedReportId ? reportName : 'New report';
  const stepIndex = STEPS.findIndex((s) => s.mode === mode);

  const Steps = (
    <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingBottom: 12 }}>
      {STEPS.map((step, i) => (
        <View key={step.mode} style={{ flex: 1 }}>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= stepIndex ? t.brand : t.border }} />
          <Text style={{ fontSize: 11, fontWeight: '700', marginTop: 6, color: i <= stepIndex ? t.textPrimary : t.textMuted }}>{`${i + 1}. ${step.label}`}</Text>
        </View>
      ))}
    </View>
  );

  /* ── 1. Choose data ───────────────────────────────────────────────── */
  if (mode === 'data') {
    return (
      <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
        <ReportHeader title={title} onBack={stepBack} />
        {Steps}
        <FlatList
          data={catalog}
          keyExtractor={(s) => s.id}
          renderItem={({ item }) => {
            const on = chosenSources.includes(item.id);
            return (
              <ListCard
                leading={<CheckBox on={on} />}
                title={item.name}
                subtitle={`${item.module} · ${item.fields.length} fields`}
                onPress={() => toggleSource(item)}
              />
            );
          }}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
        />
        <StepFooter
          bottomSpacing={bottomSpacing}
          message={message}
          label={`Next · ${chosenSources.length} selected`}
          next={() => {
            if (!chosenSources.length) {
              setMessage('Add at least one data source and select one or more columns for each source.');
              return;
            }
            setMessage(null);
            setMode('fields');
          }}
        />
      </View>
    );
  }

  /* ── 2. Choose fields ─────────────────────────────────────────────── */
  if (mode === 'fields') {
    return (
      <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
        <ReportHeader title={title} onBack={stepBack} />
        {Steps}
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 12 }}>
          {chosenSources.map((id) => {
            const source = catalog.find((s) => s.id === id);
            if (!source) return null;
            const chosen = selection[id] ?? [];
            const all = source.fields.every((f) => chosen.includes(f.id));
            return (
              <View key={id} style={box}>
                <View style={[rs.rowBetween, { marginBottom: 10 }]}>
                  <Text style={[rs.sectionTitle, { color: t.textPrimary }]}>{source.name}</Text>
                  <TouchableOpacity onPress={() => setAllFields(source, !all)} hitSlop={8}>
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: t.brand }}>{all ? 'Clear' : 'All'}</Text>
                  </TouchableOpacity>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {source.fields.map((field) => {
                    const order = chosen.indexOf(field.id);
                    const on = order >= 0;
                    return (
                      <TouchableOpacity
                        key={field.id}
                        onPress={() => toggleField(id, field.id)}
                        style={[rs.chip, { backgroundColor: on ? t.textPrimary : t.inputBg, borderColor: on ? t.textPrimary : t.inputBg }]}
                      >
                        <Text style={[rs.chipText, { color: on ? t.primaryBg : t.textSecondary }]}>{on ? `${order + 1}. ${field.label}` : field.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </ScrollView>
        <StepFooter
          bottomSpacing={bottomSpacing}
          message={message}
          label={`Next · ${columnCount} fields`}
          next={() => {
            if (!selectedSources.length || selectedSources.length !== chosenSources.length) {
              setMessage('Add at least one data source and select one or more columns for each source.');
              return;
            }
            setMessage(null);
            setMode('filters');
          }}
        />
      </View>
    );
  }

  /* ── 3. Filters (date range + search) ─────────────────────────────── */
  if (mode === 'filters') {
    const chooseDateMode = (value: CustomDateRangeMode) => {
      setDateMode(value);
      setMessage(null);
      setResult(null);
    };
    return (
      <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
        <ReportHeader title={title} onBack={stepBack} />
        {Steps}
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }} keyboardShouldPersistTaps="handled">
          <View style={box}>
            <Text style={[rs.sectionTitle, { color: t.textPrimary, marginBottom: 12 }]}>Date range</Text>
            <DateModeOption label="As of today" on={dateMode === 'as_of_today'} onPress={() => chooseDateMode('as_of_today')} />
            <DateModeOption label="Custom range" on={dateMode === 'custom_range'} onPress={() => chooseDateMode('custom_range')} />
            {dateMode === 'custom_range' ? (
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                <DateFieldButton t={t} label="From" value={from} onPress={() => setPicker('from')} />
                <DateFieldButton t={t} label="To" value={to} onPress={() => setPicker('to')} />
              </View>
            ) : null}
            <Text style={[rs.sectionTitle, { color: t.textPrimary, marginTop: 20, marginBottom: 12 }]}>Search</Text>
            <View style={[rs.search, { flex: 0, backgroundColor: t.inputBg, borderColor: t.inputBg }]}>
              <TextInput
                value={search}
                onChangeText={(v) => {
                  setSearch(v.slice(0, maxSearch));
                  setResult(null);
                }}
                placeholder="Optional"
                placeholderTextColor={t.textMuted}
                style={[rs.searchInput, { color: t.textPrimary }]}
              />
            </View>
          </View>
        </ScrollView>
        <StepFooter
          bottomSpacing={bottomSpacing}
          message={message}
          label="Run report"
          icon={<Play size={16} color="#fff" />}
          next={runCurrent}
          busy={runMutation.isPending}
        />
        <DatePickerModal
          t={t}
          visible={picker !== null}
          title={picker === 'to' ? 'To' : 'From'}
          value={picker === 'to' ? to : from}
          maxDate={istTodayIso()}
          onCancel={() => setPicker(null)}
          onConfirm={(iso) => {
            if (picker === 'from') setFrom(iso);
            else setTo(iso);
            setPicker(null);
            setMessage(null);
            setResult(null);
          }}
        />
      </View>
    );
  }

  /* ── 4. Result ───────────────────────────────────────────────────── */
  const total = result?.totalRows ?? 0;
  const columns = result?.columns ?? [];
  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ReportHeader title={reportName || 'Result'} onBack={stepBack} onExport={builder.data?.canExport && result ? exportCsv : undefined} />
      {!activeSavedReportId ? Steps : null}
      <FlatList
        data={result?.rows ?? []}
        keyExtractor={(_, index) => String(index)}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 12 }}>
            <SectionLabel text={`${formatCount(total)} rows`} />
            <Text style={{ fontSize: 12, color: t.textSecondary }}>
              {`${columns.length} fields · ${dateMode === 'custom_range' ? `${formatDisplayDate(from)} – ${formatDisplayDate(to)}` : 'As of today'}${search ? ` · “${search}”` : ''}`}
            </Text>
            {total >= rowLimit ? (
              <View style={[rs.card, { borderColor: 'transparent', backgroundColor: tint(TONES.amber, 0.12), padding: 12 }]}>
                <Text style={{ fontSize: 12.5, color: t.textPrimary }}>{`Limited to ${formatCount(rowLimit)} records. Narrow the date range or search.`}</Text>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item, index }) => (
          <ListCard
            title={columns[0] ? displayValue(item[columns[0].id]) : `#${index + 1}`}
            subtitle={columns[1] ? `${columns[1].label}: ${displayValue(item[columns[1].id])}` : undefined}
            value={columns[2] ? displayValue(item[columns[2].id]) : undefined}
            valueSub={columns[2]?.label}
            onPress={() => setRecord(item)}
          />
        )}
        ListEmptyComponent={<EmptyState icon={Table} title="No records match" body="" />}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, flexGrow: 1 }}
        initialNumToRender={10}
        windowSize={9}
        removeClippedSubviews
      />
      <View style={{ flexDirection: 'row', gap: 10, padding: 16, paddingBottom: bottomSpacing + 8, borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.cardBg }}>
        <TouchableOpacity onPress={() => setMode('fields')} style={[rs.secondaryBtn, { flex: 1, borderColor: t.border }]}>
          <Text style={[rs.secondaryBtnText, { color: t.textPrimary }]}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            // Web openSaveModal(): the name is pre-filled only when editing; otherwise a new report is created.
            setMessage(null);
            setSaveName(editingReportId ? reportName : '');
            setSaveOpen(true);
          }}
          style={[rs.primaryBtn, { flex: 2, backgroundColor: t.brand }]}
        >
          <Save size={16} color="#fff" />
          <Text style={rs.primaryBtnText}>Save</Text>
        </TouchableOpacity>
      </View>

      <BottomSheet visible={!!record} title={`Row ${record && result ? result.rows.indexOf(record) + 1 : ''}`} onClose={() => setRecord(null)}>
        {record ? <DetailList items={columns.map((c) => ({ label: c.label, value: displayValue(record[c.id]) }))} /> : null}
      </BottomSheet>

      {/* Save (web saveReportModal) — saved reports are visible to the whole team, like the web. */}
      <BottomSheet
        visible={saveOpen}
        title={editingReportId ? 'Update report' : 'Save report'}
        onClose={() => setSaveOpen(false)}
        footer={
          <View style={{ gap: 10 }}>
            <MessageBanner message={message} />
            <SheetButtons onApply={save} applyLabel={editingReportId ? 'Update' : 'Save'} busy={saveMutation.isPending} />
          </View>
        }
      >
        <Text style={[rs.fieldLabel, { color: t.textPrimary }]}>Name</Text>
        <View style={[rs.search, { flex: 0, backgroundColor: t.inputBg, borderColor: t.inputBg }]}>
          <TextInput
            value={saveName}
            onChangeText={(v) => setSaveName(v.slice(0, 200))}
            placeholder="Monthly bookings by project"
            placeholderTextColor={t.textMuted}
            style={[rs.searchInput, { color: t.textPrimary }]}
          />
        </View>
        <Text style={[rs.fieldLabel, { color: t.textPrimary }]}>Description</Text>
        <View style={[rs.search, { flex: 0, height: 90, alignItems: 'flex-start', paddingVertical: 12, backgroundColor: t.inputBg, borderColor: t.inputBg }]}>
          <TextInput
            value={description}
            onChangeText={(v) => setDescription(v.slice(0, 500))}
            placeholder="Optional"
            placeholderTextColor={t.textMuted}
            multiline
            style={[rs.searchInput, { color: t.textPrimary, height: '100%', textAlignVertical: 'top' }]}
          />
        </View>
        <View style={{ height: 8 }} />
      </BottomSheet>
    </View>
  );
}

function StepFooter({
  bottomSpacing,
  message,
  next,
  label,
  icon,
  busy,
}: {
  bottomSpacing: number;
  message: string | null;
  next: () => void;
  label: string;
  icon?: React.ReactNode;
  busy?: boolean;
}) {
  const { t } = useReportTheme();
  return (
    <View style={{ padding: 16, paddingBottom: bottomSpacing + 8, borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.cardBg, gap: 10 }}>
      <MessageBanner message={message} />
      <TouchableOpacity onPress={next} disabled={busy} style={[rs.primaryBtn, { backgroundColor: t.brand, opacity: busy ? 0.6 : 1 }]}>
        {icon}
        <Text style={rs.primaryBtnText}>{busy ? 'Running…' : label}</Text>
      </TouchableOpacity>
    </View>
  );
}

function DateModeOption({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { t } = useReportTheme();
  return (
    <TouchableOpacity onPress={onPress} style={[rs.option, { backgroundColor: on ? t.badgeBg : t.inputBg }]}>
      <Text style={{ flex: 1, fontSize: 14, fontWeight: on ? '800' : '600', color: t.textPrimary }}>{label}</Text>
      {on ? <Check size={17} color={t.brand} strokeWidth={3} /> : null}
    </TouchableOpacity>
  );
}

function CheckBox({ on }: { on: boolean }) {
  const { t } = useReportTheme();
  return (
    <View
      style={{
        width: 24,
        height: 24,
        borderRadius: 8,
        borderWidth: 2,
        borderColor: on ? t.brand : t.textMuted,
        backgroundColor: on ? t.brand : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {on ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
    </View>
  );
}

function BusyBanner({ label }: { label: string }) {
  const { t } = useReportTheme();
  return (
    <View style={{ position: 'absolute', left: 16, right: 16, bottom: 32, borderRadius: 16, padding: 14, backgroundColor: t.textPrimary }}>
      <Text style={{ color: t.primaryBg, fontWeight: '700', textAlign: 'center' }}>{label}</Text>
    </View>
  );
}

/** Plain-language validation / server message (web #customReportAlert). */
function MessageBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={{ borderRadius: 14, padding: 12, backgroundColor: tint(TONES.red, 0.12) }}>
      <Text style={{ color: TONES.red, fontSize: 13, fontWeight: '600' }}>{message}</Text>
    </View>
  );
}
