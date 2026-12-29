import React from 'react';
import { useRouter } from 'expo-router';
import { DEFAULT_PERIODS, TONES } from '../constants';
import { ReportFilterValues } from '../models/ReportTypes';
import { cell, formatCount, formatPercent, responseChart } from '../utils/reportCalculations';
import { FunnelSteps, StackedBars } from '../components/ReportCharts';
import { Badge, ListCard, SectionCard } from '../components/ReportKit';
import { baseFilterOptions, StandardReportLayout } from '../components/StandardReportLayout';

const DEFAULTS: ReportFilterValues = { period: DEFAULT_PERIODS['response-followup'] };

/** Colour of the web's suggested action (ResponseFollowUp action queue). */
const actionColor = (action: string) => {
  const a = action.toLowerCase();
  if (a.includes('call')) return TONES.red;
  if (a.includes('follow')) return TONES.amber;
  if (a.includes('visit')) return TONES.purple;
  return TONES.blue;
};

/** Web: Reports → Response & follow-up (ReportsController.ResponseFollowUp). */
export function ResponseFollowUpReportScreen() {
  const router = useRouter();
  return (
    <StandardReportLayout
      reportKey="response-followup"
      defaults={DEFAULTS}
      filterOptions={baseFilterOptions}
      listTitle={() => 'Action queue'}
      renderInsights={({ page }) => {
        const analytics = page.analytics?.responseFollowUp;
        if (!analytics) return null;
        const chart = responseChart(analytics);
        const width = (v: number) => (chart.maxCount === 0 ? 0 : (v * 100) / chart.maxCount);
        return (
          <>
            {analytics.sources.length ? (
              <SectionCard title="Queue by source">
                <StackedBars
                  legend={[
                    { label: 'No call', color: TONES.red },
                    { label: 'Overdue', color: TONES.amber },
                    { label: 'Other', color: TONES.blue },
                  ]}
                  rows={analytics.sources.map((s) => ({
                    key: s.source,
                    label: s.source,
                    total: formatCount(s.leadCount),
                    segments: [
                      { label: 'No call logged', width: width(s.noCallCount), color: TONES.red, display: formatCount(s.noCallCount) },
                      { label: 'Overdue follow-up', width: width(s.overdueCount), color: TONES.amber, display: formatCount(s.overdueCount) },
                      { label: 'Other action needed', width: width(s.otherActionCount), color: TONES.blue, display: formatCount(s.otherActionCount) },
                    ],
                  }))}
                />
              </SectionCard>
            ) : null}
            <SectionCard title="Call & follow-up">
              <FunnelSteps
                steps={[
                  { label: 'Leads', value: formatCount(analytics.totalLeads), color: TONES.blue },
                  { label: 'Call attempted', value: formatCount(analytics.callAttemptCount), rate: formatPercent(chart.attemptRate), color: TONES.teal },
                  { label: 'Overdue follow-ups', value: formatCount(analytics.overdueFollowUpCount), color: TONES.red },
                ]}
              />
            </SectionCard>
          </>
        );
      }}
      renderRow={(row, { openDetails }) => {
        const action = cell(row, 8);
        return (
          <ListCard
            title={cell(row, 0)}
            subtitle={`${cell(row, 1)} · ${cell(row, 2)}`}
            badge={action ? <Badge text={action} color={actionColor(action)} /> : undefined}
            value={cell(row, 4)}
            valueSub={cell(row, 3)}
            onPress={row.leadId ? () => router.push(`/admin/reports/lead-activity/${row.leadId}` as any) : () => openDetails(row)}
          />
        );
      }}
    />
  );
}
