import React from 'react';
import { FIELD_COPY } from '../constants';
import { CompanySettingKey } from '../models/CompanySettingsTypes';
import { SettingsCard, SettingsField, SettingsScreen } from '../components/SettingsUI';

const DOCS: { key: CompanySettingKey; doc: string }[] = [
  { key: 'InvoicePrefix', doc: 'invoice' },
  { key: 'QuotationPrefix', doc: 'quotation' },
  { key: 'BookingPrefix', doc: 'booking' },
];

/** Web "Document Numbering" card. */
export function NumberingSettingsScreen() {
  const year = new Date().getFullYear();
  return (
    <SettingsScreen sectionId="numbering">
      {({ t, values, errors, submitted, readOnly, setField }) => (
        <SettingsCard t={t} title="Prefixes" description="Added to the start of every new document number.">
          {DOCS.map(({ key, doc }) => (
            <SettingsField
              key={key}
              t={t}
              label={FIELD_COPY[key].label}
              required
              value={values[key]}
              onChangeText={(v) => setField(key, v)}
              placeholder={FIELD_COPY[key].placeholder}
              // Web help-text example: PREFIX-YYYY-0001
              help={`Example ${doc} number: ${(values[key] || '').trim() || FIELD_COPY[key].placeholder}-${year}-0001`}
              error={errors[key]}
              forceError={submitted}
              readOnly={readOnly}
              autoCapitalize="characters"
              autoCorrect={false}
            />
          ))}
        </SettingsCard>
      )}
    </SettingsScreen>
  );
}
