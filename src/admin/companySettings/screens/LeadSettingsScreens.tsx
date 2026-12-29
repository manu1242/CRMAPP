import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { AdminThemeTokens } from '../../../theme/adminTheme';
import { FIELD_COPY } from '../constants';
import { CompanySettingKey } from '../models/CompanySettingsTypes';
import { DANGER, LoadedSection, SettingsCard, SettingsField, SettingsScreen } from '../components/SettingsUI';

/* Web Views/Settings/Index.cshtml (070d3a0): Unassigned Lead Assignment, Office Working Hours,
   Lead Activity Monitoring, Lead Note Editing and Browser Session cards. */

const DEFAULT_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Neutral single / multi choice chips (brand colour stays on the primary action only). */
export function Choice({
  t,
  label,
  options,
  selected,
  onToggle,
  readOnly,
  error,
}: {
  t: AdminThemeTokens;
  label: string;
  options: { value: string; label: string }[];
  selected: (value: string) => boolean;
  onToggle: (value: string) => void;
  readOnly: boolean;
  error?: string | null;
}) {
  return (
    <View>
      <Text style={[styles.label, { color: t.textPrimary }]}>{label}</Text>
      <View style={styles.chips}>
        {options.map((o) => {
          const on = selected(o.value);
          return (
            <TouchableOpacity
              key={o.value}
              disabled={readOnly}
              onPress={() => onToggle(o.value)}
              style={[styles.chip, { borderColor: on ? t.textPrimary : t.border, backgroundColor: on ? t.inputBg : 'transparent' }]}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: readOnly }}
            >
              {on ? <Check size={13} color={t.textPrimary} /> : null}
              <Text style={{ fontSize: 13, color: on ? t.textPrimary : t.textSecondary, fontWeight: on ? '700' : '500' }}>{o.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {error ? <Text style={{ fontSize: 12, color: DANGER, marginTop: 5 }}>{error}</Text> : null}
    </View>
  );
}

export function numberField(x: LoadedSection, key: CompanySettingKey, suffix?: string, decimals = false) {
  const { t, values, errors, submitted, readOnly, setField } = x;
  return (
    <SettingsField
      t={t}
      label={FIELD_COPY[key].label}
      required={FIELD_COPY[key].required}
      value={values[key]}
      onChangeText={(v) => setField(key, (decimals ? v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') : v.replace(/[^0-9]/g, '')).slice(0, 5))}
      placeholder={FIELD_COPY[key].placeholder}
      help={FIELD_COPY[key].help}
      error={errors[key]}
      forceError={submitted}
      readOnly={readOnly}
      keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
      suffix={suffix}
    />
  );
}

/* ── Unassigned lead assignment ── */
export function LeadAssignmentSettingsScreen() {
  return (
    <SettingsScreen sectionId="leadAssignment">
      {(x) => {
        const { t, values, errors, submitted, readOnly, setField, data } = x;
        const modes = data.options?.leadAssignmentModes ?? [
          { value: 'manual', label: 'Manual' },
          { value: 'automatic', label: 'Automatic' },
        ];
        const strategies = data.options?.leadAssignmentStrategies ?? [
          { value: 'location', label: 'Nearest agent to lead location' },
          { value: 'project', label: 'Nearest project from lead location, then nearest agent' },
        ];
        const automatic = values.LeadAssignmentMode === 'automatic';
        return (
          <SettingsCard t={t} title="Unassigned lead assignment" description={FIELD_COPY.LeadAssignmentMode.help}>
            <Choice
              t={t}
              label={FIELD_COPY.LeadAssignmentMode.label}
              options={modes}
              selected={(v) => values.LeadAssignmentMode === v}
              onToggle={(v) => {
                setField('LeadAssignmentMode', v);
                if (v === 'manual') setField('LeadAssignmentStrategy', '');
              }}
              readOnly={readOnly}
              error={submitted ? errors.LeadAssignmentMode : null}
            />
            {automatic ? (
              <Choice
                t={t}
                label={FIELD_COPY.LeadAssignmentStrategy.label}
                options={strategies}
                selected={(v) => values.LeadAssignmentStrategy === v}
                onToggle={(v) => setField('LeadAssignmentStrategy', v)}
                readOnly={readOnly}
                error={submitted ? errors.LeadAssignmentStrategy : null}
              />
            ) : null}
            {automatic && values.LeadAssignmentDistribution !== undefined ? (
              <Choice
                t={t}
                label={FIELD_COPY.LeadAssignmentDistribution.label}
                options={data.options?.leadAssignmentDistributions ?? [
                  { value: 'straight', label: 'Straight' },
                  { value: 'round-robin', label: 'Round Robin' },
                ]}
                selected={(v) => (values.LeadAssignmentDistribution || 'straight') === v}
                onToggle={(v) => setField('LeadAssignmentDistribution', v)}
                readOnly={readOnly}
              />
            ) : null}
            {values.LeadAssignmentLeavePolicy !== undefined ? (
              <Choice
                t={t}
                label={FIELD_COPY.LeadAssignmentLeavePolicy.label}
                options={data.options?.leadAssignmentLeavePolicies ?? [
                  { value: 'include', label: 'Include in assignment options' },
                  { value: 'exclude', label: 'Exclude while on approved leave' },
                ]}
                selected={(v) => (values.LeadAssignmentLeavePolicy || 'include') === v}
                onToggle={(v) => setField('LeadAssignmentLeavePolicy', v)}
                readOnly={readOnly}
              />
            ) : null}
          </SettingsCard>
        );
      }}
    </SettingsScreen>
  );
}

/* ── Office working hours ── */
export function OfficeHoursSettingsScreen() {
  return (
    <SettingsScreen sectionId="officeHours">
      {(x) => {
        const { t, values, errors, submitted, readOnly, setField, data } = x;
        const days = data.options?.workingDays ?? DEFAULT_DAYS;
        const selected = (values.LeadOfficeWorkingDays || '')
          .split(',')
          .map((d) => d.trim())
          .filter(Boolean);
        const toggleDay = (day: string) => {
          const next = selected.includes(day) ? selected.filter((d) => d !== day) : [...selected, day];
          // Keep the week order (web saves a comma-separated list)
          setField('LeadOfficeWorkingDays', days.filter((d) => next.includes(d)).join(','));
        };
        const timeField = (key: 'LeadOfficeHoursStartTime' | 'LeadOfficeHoursEndTime') => (
          <SettingsField
            t={t}
            label={FIELD_COPY[key].label}
            required
            value={values[key]}
            onChangeText={(v) => setField(key, v.toUpperCase().slice(0, 8))}
            placeholder={FIELD_COPY[key].placeholder}
            help={FIELD_COPY[key].help}
            error={errors[key]}
            forceError={submitted}
            readOnly={readOnly}
            autoCapitalize="characters"
            autoCorrect={false}
          />
        );
        return (
          <SettingsCard t={t} title="Office working hours" description="Leads created outside these hours are marked in the lead response report.">
            {timeField('LeadOfficeHoursStartTime')}
            {timeField('LeadOfficeHoursEndTime')}
            <Choice
              t={t}
              label={FIELD_COPY.LeadOfficeWorkingDays.label}
              options={days.map((d) => ({ value: d, label: d.slice(0, 3) }))}
              selected={(d) => selected.includes(d)}
              onToggle={toggleDay}
              readOnly={readOnly}
              error={submitted || selected.length === 0 ? errors.LeadOfficeWorkingDays : null}
            />
          </SettingsCard>
        );
      }}
    </SettingsScreen>
  );
}

/* ── Lead activity monitoring + note editing ── */
export function LeadActivitySettingsScreen() {
  return (
    <SettingsScreen sectionId="leadActivity">
      {(x) => {
        const { t, values, readOnly, setField, data } = x;
        const units = (data.options?.timeUnits ?? ['Minutes', 'Hours']).map((u) => ({ value: u, label: u }));
        return (
          <>
            <SettingsCard t={t} title="Lead activity monitoring" description={FIELD_COPY.LeadInactivityThresholdValue.help}>
              {numberField(x, 'LeadInactivityThresholdValue', (values.LeadInactivityThresholdUnit || 'Hours').toLowerCase())}
              <Choice
                t={t}
                label="Unit"
                options={units}
                selected={(u) => (values.LeadInactivityThresholdUnit || 'Hours') === u}
                onToggle={(u) => setField('LeadInactivityThresholdUnit', u)}
                readOnly={readOnly}
              />
            </SettingsCard>
            <SettingsCard t={t} title="Lead note editing" description={FIELD_COPY.LeadNoteEditWindowValue.help}>
              {numberField(x, 'LeadNoteEditWindowValue', (values.LeadNoteEditWindowUnit || 'Hours').toLowerCase())}
              <Choice
                t={t}
                label="Unit"
                options={units}
                selected={(u) => (values.LeadNoteEditWindowUnit || 'Hours') === u}
                onToggle={(u) => setField('LeadNoteEditWindowUnit', u)}
                readOnly={readOnly}
              />
            </SettingsCard>
          </>
        );
      }}
    </SettingsScreen>
  );
}

/* ── Browser session (Admin) ── */
export function SessionSettingsScreen() {
  return (
    <SettingsScreen sectionId="session">
      {(x) => (
        <SettingsCard t={x.t} title="Browser session" description="Applies to web sign-ins. The mobile app keeps its own session.">
          {numberField(x, 'BrowserIdleTimeoutMinutes', (x.values.BrowserIdleTimeoutUnit || 'Minutes').toLowerCase(), true)}
          {x.values.BrowserIdleTimeoutUnit !== undefined ? (
            <Choice
              t={x.t}
              label="Unit"
              options={(x.data.options?.timeUnits ?? ['Minutes', 'Hours']).map((u) => ({ value: u, label: u }))}
              selected={(u) => x.values.BrowserIdleTimeoutUnit === u}
              onToggle={(u) => x.setField('BrowserIdleTimeoutUnit', u)}
              readOnly={x.readOnly}
            />
          ) : null}
          {numberField(x, 'BrowserMaximumSessionDays', 'days')}
        </SettingsCard>
      )}
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
});
