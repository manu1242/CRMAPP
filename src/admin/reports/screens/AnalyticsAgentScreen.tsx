import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Phone } from 'lucide-react-native';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { usePermissionStore } from '../../../authorization/store/permissionStore';
import { TONES } from '../constants';
import { AnalyticsLead } from '../models/ReportTypes';
import { useAnalytics } from '../hooks/useReports';
import { reportErrorMessage } from '../services/ReportsService';
import { agentLeadPills, matchesAgentLeadPill } from '../utils/reportCalculations';
import {
  Avatar,
  Badge,
  EmptyState,
  ErrorState,
  ListCard,
  ReportHeader,
  ReportSkeleton,
  SectionCard,
  useReportTheme,
} from '../components/ReportKit';
import { analyticsFiltersFromParams, LeadLifecycleSheet, TargetProgressCards, themeColor } from '../components/AnalyticsParts';
import { rs } from '../components/reportStyles';

/** Web: 360° Analytics → agent drill-down (Analytics.cshtml openAgentDrillDown). Same cached data as the list. */
export function AnalyticsAgentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<Record<string, string>>();
  const { t } = useReportTheme();
  const { bottomSpacing } = useBottomNavSpacing();
  const canSeeLeadActivity = usePermissionStore((s) => s.canSeeRoute('/admin/reports/lead-activity'));
  const agentId = String(params.agentId ?? '');
  const { period, from, to, propertyId, source, leadStatus, search } = params;
  const filters = useMemo(
    () => analyticsFiltersFromParams({ period, from, to, agentId: params.filterAgentId, propertyId, source, leadStatus, search }),
    [period, from, to, params.filterAgentId, propertyId, source, leadStatus, search]
  );
  const query = useAnalytics(filters);
  const agent = query.data?.agents.find((a) => a.id === agentId);
  const [pill, setPill] = useState('ALL');
  const [lead, setLead] = useState<AnalyticsLead | null>(null);

  const leads = useMemo(
    () => (query.data?.leads ?? []).filter((l) => l.agentId === agentId && matchesAgentLeadPill(l, pill)),
    [query.data?.leads, agentId, pill]
  );

  const header = agent ? (
    <View style={{ gap: 14, marginBottom: 14 }}>
      <SectionCard>
        <View style={[rs.rowCenter, { gap: 12 }]}>
          <Avatar label={agent.initials || '?'} color={themeColor(agent.performanceTheme)} />
          <View style={{ flex: 1 }}>
            <Text style={[rs.listTitle, { color: t.textPrimary }]}>{agent.name}</Text>
            <Text style={[rs.listSub, { color: t.textSecondary }]}>{`${agent.role} · ${agent.activeDaysMonth}/${agent.totalDaysMonth} days active`}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 24, fontWeight: '800', color: t.textPrimary }}>{`${agent.performanceScore}%`}</Text>
            <Badge text={agent.performanceLabel} color={themeColor(agent.performanceTheme)} />
          </View>
        </View>
        <View style={{ marginTop: 14, gap: 4 }}>
          {agent.phone ? (
            <View style={[rs.rowCenter, { gap: 6 }]}>
              <Phone size={13} color={t.textMuted} />
              <Text style={{ fontSize: 12.5, color: t.textSecondary }}>{agent.phone}</Text>
            </View>
          ) : null}
          <Text style={{ fontSize: 12.5, color: t.textSecondary }}>
            {`Last: ${agent.lastActivityType || '—'} · ${agent.lastActivityTime}${agent.lastConnectedLead ? ` · ${agent.lastConnectedLead}` : ''}`}
          </Text>
        </View>
      </SectionCard>
      <TargetProgressCards agent={agent} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {agentLeadPills(agent).map((p) => {
          const on = p.key === pill;
          return (
            <TouchableOpacity key={p.key} onPress={() => setPill(p.key)} style={[rs.chip, { backgroundColor: on ? t.textPrimary : t.cardBg, borderColor: on ? t.textPrimary : t.border }]}>
              <Text style={[rs.chipText, { color: on ? t.primaryBg : t.textSecondary }]}>{`${p.label} ${p.count}`}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ReportHeader title={agent?.name ?? 'Agent'} />
      <FlatList
        data={agent ? leads : []}
        keyExtractor={(l) => l.id}
        renderItem={({ item }) => (
          <ListCard
            title={item.name}
            subtitle={`${item.property} · ${item.source}`}
            badge={<Badge text={item.stage} color={themeColor(item.interestTheme)} />}
            value={item.dayTag}
            valueColor={item.dayTag === 'Overdue' ? TONES.red : undefined}
            valueSub={item.nextFollowup}
            onPress={() => setLead(item)}
          />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={
          query.isLoading ? (
            <ReportSkeleton chart={false} />
          ) : query.isError ? (
            <ErrorState message={reportErrorMessage(query.error)} onRetry={() => query.refetch()} />
          ) : (
            <EmptyState title={agent ? 'No leads for this filter' : 'Agent not found for these filters'} />
          )
        }
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpacing + 24, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => query.refetch()} colors={[t.brand]} tintColor={t.brand} />}
        initialNumToRender={8}
        windowSize={9}
      />
      <LeadLifecycleSheet
        lead={lead}
        onClose={() => setLead(null)}
        onOpenTimeline={
          canSeeLeadActivity
            ? (id) => {
                setLead(null);
                router.push(`/admin/reports/lead-activity/${id}` as any);
              }
            : undefined
        }
      />
    </View>
  );
}
