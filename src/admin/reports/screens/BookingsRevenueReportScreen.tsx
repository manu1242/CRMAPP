import React from 'react';
import { DEFAULT_PERIODS, TONES } from '../constants';
import { ReportFilterValues } from '../models/ReportTypes';
import {
  bookingChart,
  cell,
  formatINRCompact,
  formatPercent,
  indianizeMoneyText,
  moneyCell,
} from '../utils/reportCalculations';
import { FunnelSteps, StackedBars } from '../components/ReportCharts';
import { Badge, ListCard, SectionCard } from '../components/ReportKit';
import { baseFilterOptions, StandardReportLayout } from '../components/StandardReportLayout';

const DEFAULTS: ReportFilterValues = { period: DEFAULT_PERIODS['bookings-revenue'] };

/** Web: Reports → Bookings & revenue (ReportsController.BookingsRevenue — cohort = booking date). */
export function BookingsRevenueReportScreen() {
  return (
    <StandardReportLayout
      reportKey="bookings-revenue"
      defaults={DEFAULTS}
      filterOptions={baseFilterOptions}
      listTitle={() => 'By agent & source'}
      renderInsights={({ page }) => {
        const analytics = page.analytics?.bookingsRevenue;
        if (!analytics) return null;
        const chart = bookingChart(analytics);
        const kpi = (i: number) => indianizeMoneyText(page.kpis[i]?.value ?? '₹0');
        return (
          <>
            {chart.rows.length ? (
              <SectionCard title="Booked vs collected">
                <StackedBars
                  legend={[
                    { label: 'Collected', color: TONES.green },
                    { label: 'Outstanding', color: TONES.amber },
                  ]}
                  rows={chart.rows.map((r, index) => ({
                    key: `${r.label}-${index}`,
                    label: r.label,
                    total: formatINRCompact(r.bookedValue),
                    segments: [
                      { label: 'Collected in period', width: r.collectedWidth, color: TONES.green, display: indianizeMoneyText(r.cashReceivedText) },
                      { label: 'Outstanding', width: r.outstandingWidth, color: TONES.amber, display: indianizeMoneyText(r.outstandingText) },
                    ],
                    caption: `Booked ${indianizeMoneyText(r.bookedValueText)}`,
                  }))}
                />
              </SectionCard>
            ) : null}
            <SectionCard title="Collection">
              <FunnelSteps
                steps={[
                  { label: 'Booked', value: kpi(1), color: TONES.blue },
                  { label: 'Collected', value: kpi(2), rate: formatPercent(chart.collectionRate), color: TONES.green },
                  { label: 'Outstanding', value: kpi(3), color: TONES.amber },
                ]}
              />
            </SectionCard>
          </>
        );
      }}
      renderRow={(row, { openDetails }) => {
        const change = cell(row, 7);
        const up = change.startsWith('↑');
        const down = change.startsWith('↓');
        return (
          <ListCard
            title={cell(row, 0)}
            subtitle={`${cell(row, 1)} bookings · avg ${indianizeMoneyText(cell(row, 6))}`}
            badge={up || down ? <Badge text={`${indianizeMoneyText(change)} vs prev`} color={up ? TONES.green : TONES.red} /> : undefined}
            value={formatINRCompact(moneyCell(row, 2))}
            valueSub={`${formatINRCompact(moneyCell(row, 3))} collected`}
            onPress={() => openDetails(row)}
          />
        );
      }}
    />
  );
}
