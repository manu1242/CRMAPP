import React from 'react';
import { useRouter } from 'expo-router';
import { DEFAULT_PERIODS, TONES } from '../constants';
import { ReportFilterValues } from '../models/ReportTypes';
import { activityChart, cell, formatCount, formatPercent } from '../utils/reportCalculations';
import { FunnelSteps, StackedBars } from '../components/ReportCharts';
import { Badge, ListCard, SectionCard } from '../components/ReportKit';
import { baseFilterOptions, StandardReportLayout } from '../components/StandardReportLayout';

const DEFAULTS: ReportFilterValues = { period: DEFAULT_PERIODS['lead-activity'] };

/** Web: Reports → Lead activity (lead list; tap a lead for its timeline). */
export function LeadActivityReportScreen() {
  const router = useRouter();
  return (
    <StandardReportLayout
      reportKey="lead-activity"
      defaults={DEFAULTS}
      filterOptions={baseFilterOptions}
      listTitle={() => 'Leads'}
      renderInsights={({ page, firstPageRows }) => {
        const analytics = page.analytics?.leadActivity;
        const summary = activityChart(analytics, firstPageRows);
        const width = (v: number) => (summary.maxCount === 0 ? 0 : (v * 100) / summary.maxCount);
        return (
          <>
            {analytics?.sources.length ? (
              <SectionCard title="Activity by source">
                <StackedBars
                  legend={[
                    { label: 'Active', color: TONES.green },
                    { label: 'No activity', color: TONES.slate },
                  ]}
                  rows={analytics.sources.map((s) => ({
                    key: s.source,
                    label: s.source,
                    total: formatCount(s.leadCount),
                    segments: [
                      { label: 'With activity', width: width(s.activeCount), color: TONES.green, display: formatCount(s.activeCount) },
                      { label: 'No activity', width: width(s.inactiveCount), color: TONES.slate, display: formatCount(s.inactiveCount) },
                    ],
                    caption: `${s.assignedCount} assigned · ${s.unassignedCount} unassigned`,
                  }))}
                />
              </SectionCard>
            ) : null}
            <SectionCard title="Summary">
              <FunnelSteps
                steps={[
                  { label: 'Leads', value: formatCount(summary.leadCount), color: TONES.blue },
                  { label: 'With activity', value: formatCount(summary.withActivity), rate: formatPercent(summary.activityRate), color: TONES.green },
                  { label: 'No activity', value: formatCount(summary.noActivity), color: TONES.slate },
                ]}
              />
            </SectionCard>
          </>
        );
      }}
      renderRow={(row, { openDetails }) => (
        <ListCard
          title={cell(row, 0)}
          subtitle={`${cell(row, 1)} · ${cell(row, 2)}`}
          badge={cell(row, 3) ? <Badge text={cell(row, 3)} color={row.hasActivity ? TONES.green : TONES.slate} /> : undefined}
          value={cell(row, 4).split(',')[0]}
          valueSub={cell(row, 5)}
          onPress={row.leadId ? () => router.push(`/admin/reports/lead-activity/${row.leadId}` as any) : () => openDetails(row)}
        />
      )}
    />
  );
}
