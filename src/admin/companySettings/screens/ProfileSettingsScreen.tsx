import React from 'react';
import { FIELD_COPY } from '../constants';
import { SettingsCard, SettingsField, SettingsScreen } from '../components/SettingsUI';

/** Web "Company Information" card — identity and contact fields. */
export function ProfileSettingsScreen() {
  return (
    <SettingsScreen sectionId="profile">
      {({ t, values, errors, submitted, readOnly, setField }) => (
        <>
          <SettingsCard t={t} title="Business identity" description="Shown on quotations, invoices and receipts.">
            <SettingsField
              t={t}
              label={FIELD_COPY.CompanyName.label}
              required
              value={values.CompanyName}
              onChangeText={(v) => setField('CompanyName', v)}
              placeholder={FIELD_COPY.CompanyName.placeholder}
              help={FIELD_COPY.CompanyName.help}
              error={errors.CompanyName}
              forceError={submitted}
              readOnly={readOnly}
              autoCapitalize="words"
            />
            <SettingsField
              t={t}
              label={FIELD_COPY.CompanyGST.label}
              required
              value={values.CompanyGST}
              // Web: uppercase, letters/digits only, max 15
              onChangeText={(v) => setField('CompanyGST', v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15))}
              placeholder={FIELD_COPY.CompanyGST.placeholder}
              help={FIELD_COPY.CompanyGST.help}
              error={errors.CompanyGST}
              forceError={submitted}
              readOnly={readOnly}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={15}
            />
          </SettingsCard>

          <SettingsCard t={t} title="Contact" description="Official phone and email for customer correspondence.">
            <SettingsField
              t={t}
              label={FIELD_COPY.CompanyPhone.label}
              required
              prefix="+91"
              value={values.CompanyPhone}
              onChangeText={(v) => setField('CompanyPhone', v.replace(/\D/g, '').slice(0, 10))}
              placeholder={FIELD_COPY.CompanyPhone.placeholder}
              help={FIELD_COPY.CompanyPhone.help}
              error={errors.CompanyPhone}
              forceError={submitted}
              readOnly={readOnly}
              keyboardType="number-pad"
              maxLength={10}
            />
            <SettingsField
              t={t}
              label={FIELD_COPY.CompanyEmail.label}
              required
              value={values.CompanyEmail}
              onChangeText={(v) => setField('CompanyEmail', v.trim())}
              placeholder={FIELD_COPY.CompanyEmail.placeholder}
              help={FIELD_COPY.CompanyEmail.help}
              error={errors.CompanyEmail}
              forceError={submitted}
              readOnly={readOnly}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </SettingsCard>
        </>
      )}
    </SettingsScreen>
  );
}
