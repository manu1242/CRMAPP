import React from 'react';
import { FlatList, RefreshControl, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BarChart3 } from 'lucide-react-native';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { MY_TARGETS_ICON, REPORT_SHORT_NAMES, REPORT_STRINGS, REPORT_VISUALS, reportRoute, tint } from '../constants';
import { ReportMenuItem } from '../models/ReportTypes';
import { useReportsMenu } from '../hooks/useReports';
import { reportErrorMessage } from '../services/ReportsService';
import { EmptyState, ErrorState, ReportHeader, ReportSkeleton, useReportTheme } from '../components/ReportKit';
import { rs, shadow } from '../components/reportStyles';

/** Reports home — one tile per web sidebar Reports link the user may open (GET /api/v1/reports/menu). */
export function ReportsHomeScreen() {
  const router = useRouter();
  const { t, isDark } = useReportTheme();
  const { bottomSpacing } = useBottomNavSpacing();
  const menu = useReportsMenu();
  // Only keys this build has a screen for: a newer server can list a report an older app cannot open
  // (that tile would land on expo-router's "Unmatched Route").
  const items = (menu.data ?? []).filter((item) => item.canView && item.key in REPORT_VISUALS);

  const renderTile = ({ item }: { item: ReportMenuItem }) => {
    const visual = REPORT_VISUALS[item.key] ?? { icon: BarChart3, color: t.brand };
    const isMyTargets = item.key === 'analytics' && item.label === 'My Targets';
    const Icon = isMyTargets ? MY_TARGETS_ICON : visual.icon;
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => router.push(reportRoute(item.key) as any)}
        style={[rs.card, { flex: 1, backgroundColor: t.cardBg, borderColor: t.border, minHeight: 124, justifyContent: 'space-between' }, shadow(isDark)]}
      >
        <View style={{ width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(visual.color, 0.14) }}>
          <Icon size={22} color={visual.color} />
        </View>
        <Text style={{ fontSize: 15, fontWeight: '800', color: t.textPrimary, marginTop: 16 }} numberOfLines={2}>
          {isMyTargets ? item.label : REPORT_SHORT_NAMES[item.key] ?? item.label}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      <ReportHeader title={REPORT_STRINGS.home} />
      <FlatList
        data={menu.isError ? [] : items}
        keyExtractor={(item) => item.key}
        numColumns={2}
        renderItem={renderTile}
        columnWrapperStyle={{ gap: 12 }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListEmptyComponent={
          menu.isLoading ? (
            <ReportSkeleton kpis={6} rows={0} chart={false} />
          ) : menu.isError ? (
            <ErrorState message={reportErrorMessage(menu.error)} onRetry={() => menu.refetch()} />
          ) : (
            <EmptyState icon={BarChart3} title={REPORT_STRINGS.noReports} body="" />
          )
        }
        contentContainerStyle={{ padding: 16, paddingBottom: bottomSpacing + 24, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={menu.isRefetching} onRefresh={() => menu.refetch()} colors={[t.brand]} tintColor={t.brand} />}
      />
    </View>
  );
}
