import React from 'react';
import { View, Linking, StyleSheet } from 'react-native';
import Toast from 'react-native-toast-message';
import { FIELD_COPY } from '../constants';
import { SettingsButton, SettingsCard, SettingsField, SettingsScreen, LoadedSection } from '../components/SettingsUI';

function AddressForm({ x }: { x: LoadedSection }) {
  const { t, values, errors, submitted, readOnly, setField } = x;
  const fullAddress = [values.CompanyAddress, values.CompanyCity, values.CompanyState, values.CompanyPincode]
    .map((p) => (p || '').trim())
    .filter(Boolean)
    .join(', ');
  const mapValid = !!values.CompanyMapUrl && !errors.CompanyMapUrl;

  // Web #useAddressMapLink
  const fillMapFromAddress = () => {
    if (!fullAddress) {
      Toast.show({ type: 'info', text1: 'Add the address first', text2: 'Enter the street, city, state and pincode.' });
      return;
    }
    setField('CompanyMapUrl', `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`);
  };

  return (
    <>
      <SettingsCard t={t} title="Registered address" description="Printed on invoices and used for the map link.">
        <SettingsField
          t={t}
          label={FIELD_COPY.CompanyAddress.label}
          required
          multiline
          value={values.CompanyAddress}
          onChangeText={(v) => setField('CompanyAddress', v)}
          placeholder={FIELD_COPY.CompanyAddress.placeholder}
          help={FIELD_COPY.CompanyAddress.help}
          error={errors.CompanyAddress}
          forceError={submitted}
          readOnly={readOnly}
        />
        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <SettingsField
              t={t}
              label={FIELD_COPY.CompanyCity.label}
              required
              value={values.CompanyCity}
              onChangeText={(v) => setField('CompanyCity', v)}
              placeholder={FIELD_COPY.CompanyCity.placeholder}
              error={errors.CompanyCity}
              forceError={submitted}
              readOnly={readOnly}
              autoCapitalize="words"
            />
          </View>
          <View style={{ flex: 1 }}>
            <SettingsField
              t={t}
              label={FIELD_COPY.CompanyState.label}
              required
              value={values.CompanyState}
              onChangeText={(v) => setField('CompanyState', v)}
              placeholder={FIELD_COPY.CompanyState.placeholder}
              error={errors.CompanyState}
              forceError={submitted}
              readOnly={readOnly}
              autoCapitalize="words"
            />
          </View>
        </View>
        <SettingsField
          t={t}
          label={FIELD_COPY.CompanyPincode.label}
          required
          value={values.CompanyPincode}
          onChangeText={(v) => setField('CompanyPincode', v.replace(/\D/g, '').slice(0, 6))}
          placeholder={FIELD_COPY.CompanyPincode.placeholder}
          help={FIELD_COPY.CompanyPincode.help}
          error={errors.CompanyPincode}
          forceError={submitted}
          readOnly={readOnly}
          keyboardType="number-pad"
          maxLength={6}
        />
      </SettingsCard>

      <SettingsCard t={t} title="Map link" description="Optional — lets customers open your office location.">
        <SettingsField
          t={t}
          label={FIELD_COPY.CompanyMapUrl.label}
          value={values.CompanyMapUrl}
          onChangeText={(v) => setField('CompanyMapUrl', v.trim())}
          placeholder={FIELD_COPY.CompanyMapUrl.placeholder}
          help={FIELD_COPY.CompanyMapUrl.help}
          error={errors.CompanyMapUrl}
          forceError={submitted}
          readOnly={readOnly}
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <View style={styles.actions}>
          {!readOnly ? <SettingsButton t={t} label="Use company address" onPress={fillMapFromAddress} /> : null}
          {mapValid ? (
            <SettingsButton
              t={t}
              label="Test link"
              onPress={() => Linking.openURL(values.CompanyMapUrl).catch(() => Toast.show({ type: 'error', text1: 'Couldn’t open the link' }))}
            />
          ) : null}
        </View>
      </SettingsCard>
    </>
  );
}

/** Web "Company Information" card — address block and map link. */
export function AddressSettingsScreen() {
  return (
    <SettingsScreen sectionId="address">{(x) => <AddressForm x={x} />}</SettingsScreen>
  );
}

const styles = StyleSheet.create({
  twoCol: { flexDirection: 'row', gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
