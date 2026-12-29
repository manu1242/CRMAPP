import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { DEFAULT_PERIODS, DEFAULT_SLA_MINUTES, TONES } from '../constants';
import { AgentPerformanceLead, ReportFilterValues } from '../models/ReportTypes';
import { useAgentPerformanceDetails } from '../hooks/useReports';
import { reportErrorMessage } from '../services/ReportsService';
import { indianizeMoneyText } from '../utils/reportCalculations';
import { StatTiles } from '../components/ReportCharts';
import {
  Badge,
  EmptyState,
  ErrorState,
  KpiGrid,
  ListCard,
  ReportHeader,
  ReportSkeleton,
  SectionCard,
  Segmented,
  toKpiItem,
  useReportTheme,
} from '../components/ReportKit';

const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const num = (v: string | string[] | undefined) => (str(v) != null && !isNaN(Number(str(v))) ? Number(str(v)) : undefined);

type Tab = 'active' | 'dropped';

/** Web: Agent matrix → "View assigned leads" (ReportsController.AgentPerformance?details=true). */
export function AgentPerformanceDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<Record<string, string>>();
  const { t } = useReportTheme();
  const { bottomSpacing } = useBottomNavSpacing();
  const agentId = Number(str(params.agentId)) || 0;
  const [tab, setTab] = useState<Tab>('active');

  const filters: ReportFilterValues = useMemo(
    () => ({
      period: str(params.period) ?? DEFAULT_PERIODS['agent-performance'],
      from: str(params.from),
      to: str(params.to),
      source: str(params.source),
      search: str(params.search),
      slaMinutes: num(params.slaMinutes) ?? DEFAULT_SLA_MINUTES,
      slaUnit: str(params.slaUnit) as ReportFilterValues['slaUnit'],
      slaValue: num(params.slaValue),
      propertyId: num(params.propertyId),
      leadStatus: str(params.leadStatus),
    }),
    [params.period, params.from, params.to, params.source, params.search, params.slaMinutes, params.slaUnit, params.slaValue, params.propertyId, params.leadStatus]
  );

  const query = useAgentPerformanceDetails(agentId, filters);
  const details = query.data;
  const leads = tab === 'active' ? details?.leads ?? [] : details?.droppedLeads ?? [];

  const renderLead = ({ item }: { item: AgentPerformanceLead }) => (
    <ListCard
      title={item.name}
      subtitle={`${item.stage} · ${item.source} · ${item.leadAge}`}
      badge={
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Badge text={`${item.firstResponse} first call`} color={item.responseInSla ? TONES.teal : TONES.amber} />
          {item.nextFollowUp.startsWith('Overdue') ? <Badge text="Overdue" color={TONES.red} /> : null}
          {item.dropReason ? <Badge text={item.dropReason} color={TONES.red} /> : null}
        </View>
      }
      value={item.bookingSummary === 'Not booked' ? `${item.visits} visits` : indianizeMoneyText(item.bookingSummary)}
      valueSub={item.bookingSummary === 'Not booked' ? 'Not booked' : 'Booked'}
      onPress={() => router.push(`/admin/reports/lead-activity/${item.leadId}` as any)}
    />
  );

  const header = details ? (
    <View style={{ gap: 14, marginBottom: 14 }}>
      <KpiGrid items={details.kpis.map(toKpiItem)} />
      <SectionCard title="Today vs yesterday">
        <StatTiles
          items={[
            { label: 'Leads today', value: details.leadsAddedToday, color: TONES.blue },
            { label: 'Calls today', value: details.callAttemptsToday, color: TONES.teal },
            { label: 'Updated today', value: details.leadsUpdatedToday, color: TONES.purple },
            { label: 'Leads yesterday', value: details.leadsAddedYesterday, color: TONES.slate },
            { label: 'Calls yesterday', value: details.callAttemptsYesterday, color: TONES.slate },
            { label: 'Updated yesterday', value: details.leadsUpdatedYesterday, color: TONES.slate },
          ]}
        />
      </SectionCard>
      <Segmented
        options={[
          { key: 'active', label: `Active ${details.leads.length}` },
          { key: 'dropped', label: `Dropped ${details.droppedLeads.length}` },
        ]}
        value={tab}
        onChange={setTab}
      />
    </View>
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ReportHeader title={details?.agentName ?? 'Agent'} />
      <FlatList
        data={query.isLoading || query.isError ? [] : leads}
        keyExtractor={(lead) => String(lead.leadId)}
        renderItem={renderLead}
        ListHeaderComponent={header}
        ListEmptyComponent={
          query.isLoading ? (
            <ReportSkeleton kpis={4} chart={false} />
          ) : query.isError ? (
            <ErrorState message={reportErrorMessage(query.error)} onRetry={() => query.refetch()} />
          ) : (
            <EmptyState />
          )
        }
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpacing + 24, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => query.refetch()} colors={[t.brand]} tintColor={t.brand} />}
        initialNumToRender={8}
        windowSize={9}
      />
    </View>
  );
}
