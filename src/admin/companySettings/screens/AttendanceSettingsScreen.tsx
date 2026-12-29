import React from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { ATTENDANCE_STEP, FIELD_COPY } from '../constants';
import { DANGER, SettingsCard, SettingsScreen, LoadedSection } from '../components/SettingsUI';
import { Choice, numberField } from './LeadSettingsScreens';

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));

/** "8.5" → "8 h 30 min" */
const humanHours = (n: number) => {
  const h = Math.floor(n);
  const m = Math.round((n - h) * 60);
  return m ? `${h} h ${m} min` : `${h} h`;
};

function AttendanceForm({ x }: { x: LoadedSection }) {
  const { t, values, errors, submitted, readOnly, data, setField } = x;
  const raw = values.AttendanceRequiredHours;
  const hours = Number(raw);
  const valid = !errors.AttendanceRequiredHours;
  // Web input: step 0.25, min 0.25, max 24
  const step = (delta: number) => {
    const base = Number.isFinite(hours) ? hours : 8;
    const next = Math.min(24, Math.max(ATTENDANCE_STEP, Math.round((base + delta) / ATTENDANCE_STEP) * ATTENDANCE_STEP));
    setField('AttendanceRequiredHours', fmt(next));
  };

  return (
    <SettingsCard t={t} title={FIELD_COPY.AttendanceRequiredHours.label} description="Used to mark attendance status and to calculate agent payouts.">
      <View style={styles.stepper}>
        {readOnly ? null : (
          <TouchableOpacity
            onPress={() => step(-ATTENDANCE_STEP)}
            style={[styles.stepBtn, { borderColor: t.border }]}
            accessibilityLabel="Decrease by 15 minutes"
          >
            <Minus size={18} color={t.textPrimary} />
          </TouchableOpacity>
        )}
        <View style={{ flex: 1, alignItems: 'center' }}>
          <View style={styles.valueRow}>
            <TextInput
              value={raw ?? ''}
              onChangeText={(v) => setField('AttendanceRequiredHours', v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 5))}
              editable={!readOnly}
              keyboardType="decimal-pad"
              style={[styles.value, { color: valid ? t.textPrimary : DANGER }]}
              accessibilityLabel={FIELD_COPY.AttendanceRequiredHours.label}
            />
            <Text style={{ fontSize: 14, color: t.textSecondary }}>hours</Text>
          </View>
          {valid ? <Text style={{ fontSize: 12, color: t.textMuted }}>{humanHours(hours)} per working day</Text> : null}
        </View>
        {readOnly ? null : (
          <TouchableOpacity
            onPress={() => step(ATTENDANCE_STEP)}
            style={[styles.stepBtn, { borderColor: t.border }]}
            accessibilityLabel="Increase by 15 minutes"
          >
            <Plus size={18} color={t.textPrimary} />
          </TouchableOpacity>
        )}
      </View>

      {!valid && (submitted || raw !== data.values.AttendanceRequiredHours) ? (
        <Text style={{ fontSize: 12, color: DANGER }}>{errors.AttendanceRequiredHours}</Text>
      ) : null}

      <Text style={{ fontSize: 12, color: t.textSecondary, lineHeight: 17 }}>
        {valid ? `Half-day payout credit starts at ${humanHours(hours / 2)} of work. ` : ''}
        {FIELD_COPY.AttendanceRequiredHours.help}
      </Text>
    </SettingsCard>
  );
}

/** Web "No-login grace period" (Admin / Partner). */
function NoLoginCard({ x }: { x: LoadedSection }) {
  const unit = x.values.AttendanceNoLoginGraceUnit || 'Minutes';
  return (
    <SettingsCard t={x.t} title="No-login alert" description="Employees who have not logged in after this time are flagged in the Activity Monitor.">
      {numberField(x, 'AttendanceNoLoginGraceMinutes', unit.toLowerCase(), true)}
      <Choice
        t={x.t}
        label="Unit"
        options={(x.data.options?.timeUnits ?? ['Minutes', 'Hours']).map((u) => ({ value: u, label: u }))}
        selected={(u) => unit === u}
        onToggle={(u) => x.setField('AttendanceNoLoginGraceUnit', u)}
        readOnly={x.readOnly}
      />
    </SettingsCard>
  );
}

/** Web "Attendance Policy" card. */
export function AttendanceSettingsScreen() {
  return (
    <SettingsScreen sectionId="attendance">
      {(x) => (
        <>
          <AttendanceForm x={x} />
          {x.values.AttendanceNoLoginGraceMinutes !== undefined ? <NoLoginCard x={x} /> : null}
        </>
      )}
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: { width: 46, height: 46, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  value: { fontSize: 34, fontWeight: '700', minWidth: 60, textAlign: 'center', paddingVertical: 0 },
});
