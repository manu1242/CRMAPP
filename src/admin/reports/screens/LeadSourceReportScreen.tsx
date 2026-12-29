import React from 'react';
import { View } from 'react-native';
import { DEFAULT_PERIODS, SERIES_COLORS, TONES } from '../constants';
import { ReportFilterValues } from '../models/ReportTypes';
import { cell, countCell, formatCount, formatPercent, leadSourceChart } from '../utils/reportCalculations';
import { DonutChart, FunnelSteps } from '../components/ReportCharts';
import { ListCard, SectionCard } from '../components/ReportKit';
import { baseFilterOptions, StandardReportLayout } from '../components/StandardReportLayout';

const DEFAULTS: ReportFilterValues = { period: DEFAULT_PERIODS['lead-source'] };

const colorOf = (name: string, order: string[]) => {
  const index = order.indexOf(name);
  const hash = index >= 0 ? index : [...name].reduce((h, ch) => h + ch.charCodeAt(0), 0);
  return SERIES_COLORS[hash % SERIES_COLORS.length];
};

/** Web: Reports → Lead & source (ReportsController.LeadSource). */
export function LeadSourceReportScreen() {
  return (
    <StandardReportLayout
      reportKey="lead-source"
      defaults={DEFAULTS}
      filterOptions={(page) => ({ ...baseFilterOptions(page), stages: page.filter.stages })}
      listTitle={() => 'Sources'}
      renderInsights={({ firstPageRows }) => {
        const chart = leadSourceChart(firstPageRows);
        if (!chart.sources.length) return null;
        const order = chart.sources.map((s) => s.name);
        return (
          <>
            <SectionCard title="Leads by source">
              <DonutChart
                centerValue={formatCount(chart.totalLeads)}
                centerLabel="Leads"
                slices={chart.sources.map((s) => ({
                  key: s.name,
                  label: s.name,
                  value: s.count,
                  color: colorOf(s.name, order),
                  detail: `${s.assigned} assigned · ${s.unassigned} unassigned · ${s.booked} booked`,
                }))}
              />
            </SectionCard>
            <SectionCard title="Conversion">
              <FunnelSteps
                steps={[
                  { label: 'All leads', value: formatCount(chart.totalLeads), color: TONES.blue },
                  { label: 'Assigned', value: formatCount(chart.totalAssigned), rate: formatPercent(chart.assignedRate), color: TONES.purple },
                  { label: 'Booked', value: formatCount(chart.totalBooked), rate: formatPercent(chart.bookedRate), color: TONES.green },
                ]}
              />
            </SectionCard>
          </>
        );
      }}
      renderRow={(row, { firstPageRows, openDetails }) => {
        const name = cell(row, 0) || 'Unknown';
        const color = colorOf(name, firstPageRows.map((r) => cell(r, 0) || 'Unknown'));
        return (
          <ListCard
            leading={<View style={{ width: 10, height: 40, borderRadius: 5, backgroundColor: color, opacity: 0.9 }} />}
            title={name}
            subtitle={`${formatCount(countCell(row, 2))} assigned · ${formatCount(countCell(row, 9))} booked`}
            value={formatCount(countCell(row, 1))}
            valueSub={`${cell(row, 10)} conv.`}
            onPress={() => openDetails(row)}
          />
        );
      }}
    />
  );
}
