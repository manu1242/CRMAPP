import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { AdminThemeTokens } from '../../../theme/adminTheme';
import { FIELD_COPY } from '../constants';
import { analyseEmi, parsePercentage } from '../validation';
import { DANGER, SettingsButton, SettingsCard, SettingsField, SettingsScreen, LoadedSection } from '../components/SettingsUI';

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, ''));
const decimal = (v: string) => v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');

/** Plain list of the EMI stages and the two web rules. */
function EmiBreakdown({ t, structure, booking }: { t: AdminThemeTokens; structure: string; booking: string }) {
  const { stages, total } = analyseEmi(structure, booking);
  const totalOk = Math.round(total * 100) === 10000;
  const bookingValue = parsePercentage(booking);
  const first = stages[0];
  const firstOk = first != null && bookingValue !== null && Math.round(first * 100) === Math.round(bookingValue * 100);

  return (
    <View style={[styles.list, { borderColor: t.border }]}>
      {stages.map((pct, i) => (
        <View key={i} style={[styles.stageRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
          <Text style={{ fontSize: 13, color: t.textSecondary }}>{i === 0 ? 'Booking' : `Stage ${i + 1}`}</Text>
          <Text style={{ fontSize: 13, fontWeight: '700', color: pct === null ? DANGER : t.textPrimary }}>{pct === null ? '?' : `${fmt(pct)}%`}</Text>
        </View>
      ))}
      <View style={[styles.stageRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }]}>
        <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary }}>Total</Text>
        <Text style={{ fontSize: 13, fontWeight: '700', color: totalOk ? t.textPrimary : DANGER }}>{fmt(total)}%</Text>
      </View>
      {!totalOk ? <Text style={styles.ruleError}>Stages must total exactly 100%.</Text> : null}
      {!firstOk ? <Text style={styles.ruleError}>First stage must equal default booking ({booking || '—'}%).</Text> : null}
    </View>
  );
}

function FinancialForm({ x }: { x: LoadedSection }) {
  const { t, values, errors, submitted, readOnly, setField } = x;
  const stages = values.EMIStructure.split('-').map((s) => s.trim());
  const bookingValue = parsePercentage(values.BookingPercentage);
  const canAlign = !readOnly && bookingValue !== null && stages.length >= 2 && stages[0] !== values.BookingPercentage.trim();

  return (
    <>
      <SettingsCard t={t} title="Tax & booking" description="Defaults used when creating quotations, invoices and bookings.">
        <SettingsField
          t={t}
          label={FIELD_COPY.GSTRate.label}
          required
          suffix="%"
          value={values.GSTRate}
          onChangeText={(v) => setField('GSTRate', decimal(v))}
          placeholder={FIELD_COPY.GSTRate.placeholder}
          help={FIELD_COPY.GSTRate.help}
          error={errors.GSTRate}
          forceError={submitted}
          readOnly={readOnly}
          keyboardType="decimal-pad"
        />
        <SettingsField
          t={t}
          label={FIELD_COPY.BookingPercentage.label}
          required
          suffix="%"
          value={values.BookingPercentage}
          onChangeText={(v) => setField('BookingPercentage', decimal(v))}
          placeholder={FIELD_COPY.BookingPercentage.placeholder}
          help={FIELD_COPY.BookingPercentage.help}
          error={errors.BookingPercentage}
          forceError={submitted}
          readOnly={readOnly}
          keyboardType="decimal-pad"
        />
      </SettingsCard>

      <SettingsCard t={t} title="EMI payment stages" description="How the property value is split into payments, starting with the booking amount.">
        <SettingsField
          t={t}
          label={FIELD_COPY.EMIStructure.label}
          required
          value={values.EMIStructure}
          onChangeText={(v) => setField('EMIStructure', v.replace(/[^0-9.\-]/g, ''))}
          placeholder={FIELD_COPY.EMIStructure.placeholder}
          help={FIELD_COPY.EMIStructure.help}
          error={errors.EMIStructure}
          forceError={submitted}
          readOnly={readOnly}
          keyboardType="numbers-and-punctuation"
          autoCorrect={false}
        />
        <EmiBreakdown t={t} structure={values.EMIStructure} booking={values.BookingPercentage} />
        {canAlign ? (
          <SettingsButton
            t={t}
            label={`Set first stage to ${values.BookingPercentage.trim()}%`}
            onPress={() => setField('EMIStructure', [values.BookingPercentage.trim(), ...stages.slice(1)].join('-'))}
          />
        ) : null}
      </SettingsCard>
    </>
  );
}

/** Web "Financial Configuration" card. */
export function FinancialSettingsScreen() {
  return (
    <SettingsScreen sectionId="financial">{(x) => <FinancialForm x={x} />}</SettingsScreen>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingHorizontal: 12 },
  stageRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9 },
  ruleError: { fontSize: 12, color: DANGER, paddingBottom: 8 },
});
