import React, { useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import Toast from 'react-native-toast-message';
import { Flame, Trophy } from 'lucide-react-native';
import { DEFAULT_PERIODS, TONES, tint } from '../constants';
import { AnalyticsAgent, AnalyticsLead, AnalyticsPayload, ReportFilterValues } from '../models/ReportTypes';
import { useAssignAnalyticsLead, useSaveAnalyticsTargets } from '../hooks/useReports';
import { reportErrorMessage } from '../services/ReportsService';
import { addDaysIso, agentTargetProgress, formatCr, istTodayIso } from '../utils/reportCalculations';
import { Badge, BottomSheet, DetailList, ProgressBar, SectionCard, SheetButtons, useReportTheme } from './ReportKit';
import { rs } from './reportStyles';

/* ── Filters ⇄ route params (the agent drill-down re-uses the same cached query) ──────────── */

export const ANALYTICS_DEFAULTS: ReportFilterValues = { period: DEFAULT_PERIODS.analytics };

/** `agentKey` lets the drill-down route (whose path segment is already `agentId`) carry the filter as `filterAgentId`. */
export function analyticsParams(filters: ReportFilterValues, agentKey = 'agentId'): string {
  const entries: [string, string | number | undefined][] = [
    ['period', filters.period],
    ['from', filters.period === 'custom' ? filters.from : undefined],
    ['to', filters.period === 'custom' ? filters.to : undefined],
    [agentKey, filters.agentId],
    ['propertyId', filters.propertyId],
    ['source', filters.source],
    ['leadStatus', filters.leadStatus],
    ['search', filters.search],
  ];
  const q = entries
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return q ? `?${q}` : '';
}

export function analyticsFiltersFromParams(params: Record<string, string | string[] | undefined>): ReportFilterValues {
  const s = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v) || undefined;
  };
  const n = (key: string) => (s(key) != null && !isNaN(Number(s(key))) ? Number(s(key)) : undefined);
  const filters: ReportFilterValues = { period: s('period') ?? ANALYTICS_DEFAULTS.period };
  if (filters.period === 'custom') {
    filters.from = s('from');
    filters.to = s('to');
  }
  if (n('agentId') != null) filters.agentId = n('agentId');
  if (n('propertyId') != null) filters.propertyId = n('propertyId');
  if (s('source')) filters.source = s('source');
  if (s('leadStatus')) filters.leadStatus = s('leadStatus');
  if (s('search')) filters.search = s('search');
  return filters;
}

/** Web theme names (emerald / amber / rose / indigo) → colour. */
export const themeColor = (theme: string) =>
  theme === 'emerald' ? TONES.green : theme === 'amber' ? TONES.amber : theme === 'indigo' ? TONES.blue : TONES.red;

/* ── Target progress (web "Agent My Targets" portal / drill-down quota bars) ──────────────── */

export function TargetProgressCards({ agent, greet }: { agent: AnalyticsAgent; greet?: boolean }) {
  const { t } = useReportTheme();
  const p = agentTargetProgress(agent);
  const rows = [
    {
      label: 'Bookings',
      value: `${agent.bookingsDone} / ${agent.bookingTarget}`,
      pct: p.bookingsPct,
      color: TONES.green,
      status: agent.bookingTarget === 0 ? 'Not set' : p.remBookings === 0 ? 'Achieved' : `${p.remBookings} more`,
    },
    {
      label: 'Lead closures',
      value: `${agent.leadsClosed} / ${agent.leadsTarget}`,
      pct: p.leadsPct,
      color: TONES.blue,
      status: agent.leadsTarget === 0 ? 'Not set' : p.remLeads === 0 ? 'Achieved' : `${p.remLeads} more`,
    },
    {
      label: 'Site visits',
      value: `${agent.siteVisitsDone} / ${agent.siteVisitTarget}`,
      pct: p.visitsPct,
      color: TONES.purple,
      status: agent.siteVisitTarget === 0 ? 'Not set' : p.remVisits === 0 ? 'Achieved' : `${p.remVisits} more`,
    },
    {
      label: 'Revenue',
      value: `${formatCr(agent.revenueAchievedCr)} / ${formatCr(agent.revenueTargetCr)}`,
      pct: p.revPct,
      color: TONES.pink,
      status: agent.revenueTargetCr === 0 ? 'Not set' : p.remRevCr === 0 ? 'Achieved' : `${formatCr(p.remRevCr)} left`,
    },
  ];
  const heroColor = p.isAchieved ? TONES.green : TONES.amber;
  const heroText = !p.hasTargets
    ? 'Targets not assigned yet'
    : p.isAchieved
      ? 'Targets achieved'
      : p.isAlmostThere
        ? 'Almost there'
        : 'This month';
  return (
    <>
      {greet ? (
        <View style={[rs.card, { backgroundColor: tint(heroColor, 0.12), borderColor: 'transparent' }]}>
          <View style={[rs.rowCenter, { gap: 8 }]}>
            {p.isAchieved ? <Trophy size={16} color={heroColor} /> : <Flame size={16} color={heroColor} />}
            <Text style={{ fontSize: 12, fontWeight: '800', color: heroColor }}>{heroText.toUpperCase()}</Text>
          </View>
          <View style={[rs.rowBetween, { marginTop: 10 }]}>
            <View>
              <Text style={{ fontSize: 30, fontWeight: '800', color: t.textPrimary, letterSpacing: -0.8 }}>{`${p.conversionRate}%`}</Text>
              <Text style={{ fontSize: 12, fontWeight: '600', color: t.textSecondary }}>
                {`Conversion · ${agent.conversionBarNumerator}/${agent.conversionBarDenominator}`}
              </Text>
            </View>
            <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary, maxWidth: '50%', textAlign: 'right' }} numberOfLines={2}>
              {agent.name}
            </Text>
          </View>
        </View>
      ) : null}
      <SectionCard title="Targets">
        <View style={{ gap: 16 }}>
          {rows.map((row) => (
            <View key={row.label} style={{ gap: 7 }}>
              <View style={rs.rowBetween}>
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: t.textPrimary }}>{row.label}</Text>
                <Text style={{ fontSize: 13.5, fontWeight: '800', color: t.textPrimary }}>{row.value}</Text>
              </View>
              <ProgressBar pct={row.pct} color={row.color} />
              <View style={rs.rowBetween}>
                <Text style={{ fontSize: 11.5, color: t.textMuted }}>{`${row.pct}%`}</Text>
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: row.status === 'Achieved' ? TONES.green : t.textSecondary }}>{row.status}</Text>
              </View>
            </View>
          ))}
        </View>
        <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 14 }}>
          {`Site visit today: ${agent.siteVisitTodayDone ? 'Done' : 'Pending'}`}
        </Text>
      </SectionCard>
    </>
  );
}

/* ── Unassigned pool (Admin) — web openUnassignedPool + assignUnassignedLead ─────────────── */

export function UnassignedPoolSheet({ data, visible, onClose }: { data: AnalyticsPayload; visible: boolean; onClose: () => void }) {
  const { t } = useReportTheme();
  const assign = useAssignAnalyticsLead();
  const [choice, setChoice] = useState<Record<string, string>>({});
  // Web: only agents active in admin are offered.
  const activeAgents = data.agents.filter((a) => a.adminStatus === 'Active');

  const submit = (leadId: string) => {
    const agentId = choice[leadId];
    if (!agentId) {
      Toast.show({ type: 'info', text1: 'Select an active agent before assigning this lead.' });
      return;
    }
    assign.mutate(
      { leadId: Number(leadId), agentId: Number(agentId) },
      {
        onSuccess: () => Toast.show({ type: 'success', text1: 'Lead assigned' }),
        onError: (err) => Toast.show({ type: 'error', text1: 'Could not assign lead', text2: reportErrorMessage(err) }),
      }
    );
  };

  return (
    <BottomSheet visible={visible} title={`Unassigned · ${data.unassigned.length}`} onClose={onClose}>
      {data.unassigned.length === 0 ? (
        <Text style={{ textAlign: 'center', color: t.textMuted, paddingVertical: 24 }}>No unassigned leads</Text>
      ) : (
        data.unassigned.map((lead) => (
          <View key={lead.id} style={{ paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: t.border, gap: 10 }}>
            <View>
              <Text style={{ fontSize: 14, fontWeight: '700', color: t.textPrimary }}>{lead.name}</Text>
              <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }}>
                {[lead.property, lead.source, lead.phone].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {activeAgents.length === 0 ? (
              <Text style={{ fontSize: 12, color: t.textMuted }}>No active employees available</Text>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {activeAgents.map((agent) => {
                  const on = choice[lead.id] === agent.id;
                  return (
                    <TouchableOpacity
                      key={agent.id}
                      onPress={() => setChoice((c) => ({ ...c, [lead.id]: agent.id }))}
                      style={[rs.chip, { height: 30, backgroundColor: on ? t.textPrimary : t.inputBg, borderColor: on ? t.textPrimary : t.inputBg }]}
                    >
                      <Text style={[rs.chipText, { fontSize: 12, color: on ? t.primaryBg : t.textSecondary }]}>{agent.name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
            <TouchableOpacity
              onPress={() => submit(lead.id)}
              disabled={assign.isPending}
              style={[rs.smallBtn, { backgroundColor: t.brand, alignSelf: 'flex-start', opacity: assign.isPending ? 0.6 : 1 }]}
            >
              <Text style={[rs.smallBtnText, { color: '#fff' }]}>Assign</Text>
            </TouchableOpacity>
          </View>
        ))
      )}
    </BottomSheet>
  );
}

/* ── Admin quota control — web handleAdminUpdateAgentTarget (current month, revenue in ₹ Cr) ─ */

function currentMonth() {
  const today = istTodayIso();
  const [y, m] = today.split('-').map(Number);
  const start = `${today.slice(0, 8)}01`;
  const end = addDaysIso(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`, -1);
  return { start, end };
}

export function QuotaSheet({ agent, visible, onClose }: { agent: AnalyticsAgent | null; visible: boolean; onClose: () => void }) {
  const { t } = useReportTheme();
  const save = useSaveAnalyticsTargets();
  const [values, setValues] = useState({ leads: '', visits: '', bookings: '', revenueCr: '' });

  const onShow = () =>
    agent &&
    setValues({
      leads: String(agent.leadsTarget),
      visits: String(agent.siteVisitTarget),
      bookings: String(agent.bookingTarget),
      revenueCr: String(agent.revenueTargetCr),
    });

  const submit = () => {
    if (!agent) return;
    const nums = [values.leads, values.visits, values.bookings, values.revenueCr].map((v) => Number(v || 0));
    if (nums.some((v) => !Number.isFinite(v) || v < 0)) {
      Toast.show({ type: 'error', text1: 'Target values cannot be negative.' });
      return;
    }
    const { start, end } = currentMonth();
    save.mutate(
      {
        agentId: Number(agent.id),
        periodStart: start,
        periodEnd: end,
        leadClosuresTarget: nums[0],
        siteVisitsTarget: nums[1],
        bookingsTarget: nums[2],
        revenueTarget: Number((nums[3] * 10000000).toFixed(2)),
      },
      {
        onSuccess: (res) => {
          Toast.show({ type: 'success', text1: res.message || 'Employee targets saved and notification sent.' });
          onClose();
        },
        onError: (err) => Toast.show({ type: 'error', text1: 'Could not save targets', text2: reportErrorMessage(err) }),
      }
    );
  };

  // A render helper (not a component) so the inputs keep focus while typing.
  const field = (label: string, k: keyof typeof values) => (
    <View key={k} style={{ flexBasis: '47%', flexGrow: 1 }}>
      <Text style={[rs.fieldLabel, { color: t.textPrimary, marginTop: 14, marginBottom: 8 }]}>{label}</Text>
      <View style={[rs.search, { flex: 0, backgroundColor: t.inputBg, borderColor: t.inputBg }]}>
        <TextInput
          value={values[k]}
          onChangeText={(v) => setValues((s) => ({ ...s, [k]: v.replace(/[^0-9.]/g, '') }))}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={t.textMuted}
          style={[rs.searchInput, { color: t.textPrimary }]}
        />
      </View>
    </View>
  );

  return (
    <BottomSheet
      visible={visible}
      title={agent ? agent.name : 'Targets'}
      onClose={onClose}
      onShow={onShow}
      footer={<SheetButtons onApply={submit} applyLabel="Save targets" busy={save.isPending} />}
    >
      <Text style={{ fontSize: 12.5, color: t.textSecondary }}>This month</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 }}>
        {field('Lead closures', 'leads')}
        {field('Site visits', 'visits')}
        {field('Bookings', 'bookings')}
        {field('Revenue (₹ Cr)', 'revenueCr')}
      </View>
      <View style={{ height: 8 }} />
    </BottomSheet>
  );
}

/* ── Lead lifecycle (web "Lead Activity & Lifecycle" view) ───────────────────────────────── */

export function LeadLifecycleSheet({
  lead,
  onClose,
  onOpenTimeline,
}: {
  lead: AnalyticsLead | null;
  onClose: () => void;
  onOpenTimeline?: (leadId: string) => void;
}) {
  const { t } = useReportTheme();
  return (
    <BottomSheet
      visible={!!lead}
      title={lead?.name ?? ''}
      onClose={onClose}
      footer={
        lead && onOpenTimeline ? <SheetButtons onApply={() => onOpenTimeline(lead.id)} applyLabel="Full timeline" /> : undefined
      }
    >
      {lead ? (
        <View style={{ gap: 14 }}>
          <View style={[rs.rowCenter, { gap: 6, flexWrap: 'wrap' }]}>
            <Badge text={lead.stage} color={themeColor(lead.interestTheme)} />
            <Badge text={lead.dayTag} color={TONES.blue} />
          </View>
          <DetailList
            items={[
              { label: 'Project', value: lead.property },
              { label: 'Source', value: lead.source },
              { label: 'Agent', value: lead.assignmentHistory },
              { label: 'Phone', value: lead.phone },
              { label: 'Requirement', value: lead.buyerRequirements || lead.budget },
              { label: 'Joined', value: lead.joinedDateTime },
              { label: 'Next follow-up', value: lead.nextFollowup },
              { label: 'Site visits', value: lead.siteVisitsDetail },
              { label: 'Last activity', value: `${lead.lastActivity} · ${lead.lastTime}` },
            ]}
          />
          {lead.detailedActivities.length ? (
            <View style={{ gap: 10 }}>
              <Text style={[rs.sectionTitle, { color: t.textPrimary }]}>Activity</Text>
              {lead.detailedActivities.map((a, i) => (
                <View key={`${a.dateTime}-${i}`} style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: TONES.blue, marginTop: 6 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary }}>{a.summary}</Text>
                    <Text style={{ fontSize: 11.5, color: t.textMuted, marginTop: 2 }}>{`${a.type} · ${a.agent} · ${a.dateTime}`}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </BottomSheet>
  );
}
