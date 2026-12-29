import React, { useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import { Plus } from 'lucide-react-native';
import { DEFAULT_PERIODS, DEFAULT_SLA_MINUTES, TONES } from '../constants';
import { AgentTarget, ReportFilterValues, ReportPage } from '../models/ReportTypes';
import { useSaveAgentTarget } from '../hooks/useReports';
import { reportErrorMessage } from '../services/ReportsService';
import {
  agentChart,
  agentFunnel,
  agentInitials,
  addDaysIso,
  cell,
  countCell,
  formatCount,
  formatINR,
  formatINRCompact,
  formatPercent,
  indianizeMoneyText,
  istTodayIso,
} from '../utils/reportCalculations';
import { FunnelSteps, StackedBars, StatTiles } from '../components/ReportCharts';
import {
  Avatar,
  Badge,
  BottomSheet,
  EmptyState,
  ListCard,
  ProgressBar,
  SectionCard,
  Segmented,
  SheetButtons,
  useReportTheme,
} from '../components/ReportKit';
import { DateFieldButton, DatePickerModal, formatDisplayDate } from '../components/DatePickerModal';
import { baseFilterOptions, StandardReportLayout } from '../components/StandardReportLayout';
import { rs } from '../components/reportStyles';

type Tab = 'overview' | 'targets' | 'activity';
const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'targets', label: 'Targets' },
  { key: 'activity', label: 'Activity' },
];

const DEFAULTS: ReportFilterValues = { period: DEFAULT_PERIODS['agent-performance'], slaMinutes: DEFAULT_SLA_MINUTES };

/** Query string carried to the agent drill-down (same filters as the web modal request). */
export function agentDetailsQuery(filters: ReportFilterValues): string {
  const entries: [string, string | number | undefined][] = [
    ['period', filters.period],
    ['from', filters.period === 'custom' ? filters.from : undefined],
    ['to', filters.period === 'custom' ? filters.to : undefined],
    ['source', filters.source],
    ['search', filters.search],
    ['slaMinutes', filters.slaMinutes],
    ['slaUnit', filters.slaValue != null ? filters.slaUnit : undefined],
    ['slaValue', filters.slaValue],
    ['propertyId', filters.propertyId],
    ['leadStatus', filters.leadStatus],
  ];
  const query = entries
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return query ? `?${query}` : '';
}

/** Web: Reports → Agent matrix (ReportsController.AgentPerformance). */
export function AgentMatrixReportScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('overview');
  const [targetOpen, setTargetOpen] = useState(false);
  const [pageForTargets, setPageForTargets] = useState<ReportPage | null>(null);

  return (
    <>
      <StandardReportLayout
        reportKey="agent-performance"
        defaults={DEFAULTS}
        filterOptions={(page) => ({
          ...baseFilterOptions(page),
          slaOptions: page.filter.slaOptions,
          properties: page.filter.properties,
          leadStatuses: page.filter.leadStatuses,
        })}
        showList={() => tab === 'overview'}
        listTitle={() => 'Agents'}
        renderInsights={({ page, firstPageRows }) => (
          <>
            <Segmented options={TABS} value={tab} onChange={setTab} />
            {tab === 'overview' ? <Overview page={page} rows={firstPageRows} /> : null}
            {tab === 'targets' ? (
              <Targets
                targets={page.agentTargets ?? []}
                canManage={page.canManageAgentTargets}
                onAdd={() => {
                  setPageForTargets(page);
                  setTargetOpen(true);
                }}
              />
            ) : null}
            {tab === 'activity' ? <Engagement page={page} /> : null}
          </>
        )}
        renderRow={(row, { filters, openDetails }) => {
          const name = cell(row, 0) || 'Unassigned';
          const agentId = row.drilldownAgentId;
          return (
            <ListCard
              leading={<Avatar label={agentInitials(name)} color={agentId ? TONES.purple : TONES.slate} />}
              title={name}
              subtitle={`${cell(row, 7)} conv. · ${cell(row, 2)} in SLA`}
              badge={
                row.agentIsNew || row.agentIsActive === false ? (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {row.agentIsNew ? <Badge text="New" color={TONES.blue} /> : null}
                    {row.agentIsActive === false && agentId ? <Badge text="Inactive" color={TONES.red} /> : null}
                  </View>
                ) : undefined
              }
              value={formatCount(countCell(row, 1))}
              valueSub={`${indianizeMoneyText(cell(row, 8))}`}
              onPress={
                agentId
                  ? () => router.push(`/admin/reports/agent-performance/${agentId}${agentDetailsQuery(filters)}` as any)
                  : () => openDetails(row)
              }
            />
          );
        }}
      />
      {pageForTargets ? (
        <TargetSheet page={pageForTargets} visible={targetOpen} onClose={() => setTargetOpen(false)} />
      ) : null}
    </>
  );
}

/* ── Overview tab (web "Leads & Booked Value by Agent", "Response & SLA Funnel", lifecycle) ── */

function Overview({ page, rows }: { page: ReportPage; rows: ReportPage['tables'][number]['rows'] }) {
  const analytics = page.analytics?.agentPerformance;
  const chart = agentChart(rows);
  const funnel = analytics ? agentFunnel(analytics) : null;
  const width = (v: number) => (chart.maxTotal === 0 ? 0 : (v * 100) / chart.maxTotal);
  return (
    <>
      {chart.agents.length ? (
        <SectionCard title="Leads by agent">
          <StackedBars
            legend={[
              { label: 'Assigned', color: TONES.blue },
              { label: 'Booked', color: TONES.green },
              { label: 'Follow-ups done', color: TONES.amber },
            ]}
            rows={chart.agents.map((a) => ({
              key: a.name,
              label: a.name,
              total: formatINRCompact(a.bookedValue),
              segments: [
                { label: 'Assigned', width: width(a.assigned), color: TONES.blue, display: formatCount(a.assigned) },
                { label: 'Booked', width: width(a.bookings), color: TONES.green, display: formatCount(a.bookings) },
                { label: 'Follow-ups done', width: width(a.completed), color: TONES.amber, display: formatCount(a.completed) },
              ],
            }))}
          />
        </SectionCard>
      ) : null}
      {analytics && funnel ? (
        <>
          <SectionCard title="Response & SLA">
            <FunnelSteps
              steps={[
                { label: 'Assigned', value: formatCount(analytics.assignedLeadCount), color: TONES.blue },
                {
                  label: `In SLA (${analytics.responseInSlaCount}/${analytics.attemptedCallCount})`,
                  value: formatPercent(funnel.slaRate),
                  color: TONES.teal,
                },
                { label: 'Bookings', value: formatCount(analytics.bookingCount), rate: `${formatPercent(funnel.assignedBookingRate)} conv.`, color: TONES.green },
              ]}
            />
          </SectionCard>
          <SectionCard title="Lead stages">
            <StatTiles
              items={[
                { label: 'New', value: analytics.newLeadCount, color: TONES.blue },
                { label: 'Contacted', value: analytics.contactedLeadCount, color: TONES.teal },
                { label: 'Follow-up due', value: analytics.pendingFollowUpLeadCount, color: TONES.amber },
                { label: 'Visits done', value: analytics.completedSiteVisitLeadCount, color: TONES.purple },
                { label: 'Booked', value: analytics.confirmedBookingLeadCount, color: TONES.green },
                { label: 'Dropped', value: analytics.droppedLeadCount, color: TONES.red },
              ]}
            />
          </SectionCard>
        </>
      ) : null}
    </>
  );
}

/* ── Targets tab (web "Agent / employee targets & progress") ─────────────────────────────── */

const targetText = (metric: string, value: number) =>
  metric === 'Revenue' ? formatINR(value) : String(Math.round(value * 100) / 100);

function Targets({ targets, canManage, onAdd }: { targets: AgentTarget[]; canManage: boolean; onAdd: () => void }) {
  const { t } = useReportTheme();
  return (
    <SectionCard
      title="Targets"
      right={
        canManage ? (
          <TouchableOpacity onPress={onAdd} style={[rs.smallBtn, { backgroundColor: t.badgeBg }]}>
            <Plus size={14} color={t.brand} />
            <Text style={[rs.smallBtnText, { color: t.brand }]}>Set target</Text>
          </TouchableOpacity>
        ) : undefined
      }
    >
      {targets.length === 0 ? (
        <EmptyState title="No targets yet" body="" />
      ) : (
        <View style={{ gap: 16 }}>
          {targets.map((target) => (
            <View key={target.targetId} style={{ gap: 6 }}>
              <View style={rs.rowBetween}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary, flex: 1 }} numberOfLines={1}>
                  {target.agentName}
                </Text>
                <Text style={{ fontSize: 13, fontWeight: '800', color: t.textPrimary }}>
                  {`${target.progressPercentage.toFixed(1).replace(/\.0$/, '')}%`}
                </Text>
              </View>
              <ProgressBar pct={target.progressPercentage} color={target.progressPercentage >= 100 ? TONES.green : TONES.purple} />
              <Text style={{ fontSize: 12, color: t.textSecondary }}>
                {`${target.metricLabel} · ${targetText(target.metric, target.achievedValue)} / ${targetText(target.metric, target.targetValue)} · ${formatDisplayDate(target.periodStart)} – ${formatDisplayDate(target.periodEnd)}`}
              </Text>
            </View>
          ))}
        </View>
      )}
    </SectionCard>
  );
}

/* ── Activity tab (web "Agent attendance & engagement" + touchpoints before booking) ─────── */

function Engagement({ page }: { page: ReportPage }) {
  const { t } = useReportTheme();
  return (
    <>
      <SectionCard title="Attendance & engagement">
        {!page.agentEngagement?.length ? (
          <EmptyState title="No activity yet" body="" />
        ) : (
          <View style={{ gap: 14 }}>
            {page.agentEngagement?.map((agent) => (
              <View key={agent.agentId} style={{ gap: 8 }}>
                <View style={rs.rowBetween}>
                  <View style={[rs.rowCenter, { gap: 10, flex: 1 }]}>
                    <Avatar label={agentInitials(agent.agentName)} color={TONES.purple} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }} numberOfLines={1}>
                        {agent.agentName}
                      </Text>
                      <Text style={{ fontSize: 12, color: t.textSecondary }}>
                        {`${agent.activeDaysThisMonth}/${agent.elapsedMonthDays} days active`}
                      </Text>
                    </View>
                  </View>
                  <Badge text={agent.isInactiveForSla ? 'Inactive >24h' : 'Recent'} color={agent.isInactiveForSla ? TONES.red : TONES.green} />
                </View>
                <StatTiles
                  items={[
                    { label: 'Calls', value: agent.callAttempts, color: TONES.blue },
                    { label: 'No answer', value: agent.noAnswerCalls, color: TONES.amber },
                    { label: 'WhatsApp', value: agent.whatsAppMessages, color: TONES.green },
                    { label: 'Visits', value: agent.completedVisits, color: TONES.purple },
                    { label: 'Notes', value: agent.notes, color: TONES.teal },
                    { label: 'Stage updates', value: agent.stageUpdates, color: TONES.pink },
                  ]}
                />
              </View>
            ))}
          </View>
        )}
      </SectionCard>
      {page.touchpointConversions?.length ? (
        <SectionCard title="Touchpoints before booking">
          <View style={{ gap: 12 }}>
            {page.touchpointConversions.map((channel) => (
              <View key={channel.channel} style={rs.rowBetween}>
                <View style={{ flex: 1 }}>
                  <View style={[rs.rowCenter, { gap: 8 }]}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }}>{channel.channel}</Text>
                    {channel.isHighestConversionRate ? <Badge text="Best" color={TONES.green} /> : null}
                  </View>
                  <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>
                    {`${channel.leadsWithTouchpoint} leads · ${channel.bookedLeads} booked`}
                  </Text>
                </View>
                <Text style={{ fontSize: 16, fontWeight: '800', color: t.textPrimary }}>
                  {`${(Math.round(channel.conversionRate * 10) / 10).toString()}%`}
                </Text>
              </View>
            ))}
          </View>
        </SectionCard>
      ) : null}
    </>
  );
}

/* ── Admin: set an agent target (web SaveAgentTarget form) ───────────────────────────────── */

function monthBounds() {
  const today = istTodayIso();
  const start = `${today.slice(0, 8)}01`;
  const [y, m] = today.split('-').map(Number);
  const end = addDaysIso(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`, -1);
  return { start, end };
}

function Pill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { t } = useReportTheme();
  return (
    <TouchableOpacity onPress={onPress} style={[rs.chip, { backgroundColor: on ? t.textPrimary : t.inputBg, borderColor: on ? t.textPrimary : t.inputBg }]}>
      <Text style={[rs.chipText, { color: on ? t.primaryBg : t.textSecondary }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function TargetSheet({ page, visible, onClose }: { page: ReportPage; visible: boolean; onClose: () => void }) {
  const { t } = useReportTheme();
  const save = useSaveAgentTarget();
  const [agentId, setAgentId] = useState<number | null>(null);
  const [metric, setMetric] = useState(page.targetMetrics?.[0]?.key ?? 'LeadClosures');
  const [range, setRange] = useState(monthBounds());
  const [value, setValue] = useState('');
  const [picker, setPicker] = useState<'start' | 'end' | null>(null);

  const reset = () => {
    setAgentId(null);
    setMetric(page.targetMetrics?.[0]?.key ?? 'LeadClosures');
    setRange(monthBounds());
    setValue('');
  };

  const submit = () => {
    const amount = Number(value);
    if (!agentId || !(amount > 0) || range.end < range.start) {
      Toast.show({ type: 'error', text1: 'Check the form', text2: 'Choose a valid agent, target metric, date period, and positive target value.' });
      return;
    }
    save.mutate(
      { agentId, metric, periodStart: range.start, periodEnd: range.end, targetValue: amount },
      {
        onSuccess: () => {
          Toast.show({ type: 'success', text1: 'Agent target saved.' });
          onClose();
        },
        onError: (err) => Toast.show({ type: 'error', text1: 'Not saved', text2: reportErrorMessage(err) }),
      }
    );
  };

  return (
    <BottomSheet visible={visible} title="Set target" onClose={onClose} onShow={reset} footer={<SheetButtons onApply={submit} applyLabel="Save target" busy={save.isPending} />}>
      <Text style={[rs.fieldLabel, { color: t.textPrimary }]}>Agent</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {page.filter.agents.map((a) => (
          <Pill key={a.id} label={a.name} on={agentId === a.id} onPress={() => setAgentId(a.id)} />
        ))}
      </View>
      <Text style={[rs.fieldLabel, { color: t.textPrimary }]}>Metric</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(page.targetMetrics ?? []).map((m) => (
          <Pill key={m.key} label={m.label} on={metric === m.key} onPress={() => setMetric(m.key)} />
        ))}
      </View>
      <Text style={[rs.fieldLabel, { color: t.textPrimary }]}>Period</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <DateFieldButton t={t} label="Start" value={range.start} onPress={() => setPicker('start')} />
        <DateFieldButton t={t} label="End" value={range.end} onPress={() => setPicker('end')} />
      </View>
      <Text style={[rs.fieldLabel, { color: t.textPrimary }]}>{metric === 'Revenue' ? 'Target (₹)' : 'Target'}</Text>
      <View style={[rs.search, { flex: 0, backgroundColor: t.inputBg, borderColor: t.inputBg }]}>
        <TextInput
          value={value}
          onChangeText={(v) => setValue(v.replace(/[^0-9.]/g, ''))}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={t.textMuted}
          style={[rs.searchInput, { color: t.textPrimary }]}
        />
      </View>
      <View style={{ height: 8 }} />
      <DatePickerModal
        t={t}
        visible={picker !== null}
        title={picker === 'end' ? 'End' : 'Start'}
        value={picker === 'end' ? range.end : range.start}
        onCancel={() => setPicker(null)}
        onConfirm={(iso) => {
          setRange((r) => (picker === 'end' ? { ...r, end: iso } : { ...r, start: iso }));
          setPicker(null);
        }}
      />
    </BottomSheet>
  );
}
