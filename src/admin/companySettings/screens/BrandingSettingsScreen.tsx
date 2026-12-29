import React from 'react';
import { View, Text, Image, Alert, StyleSheet } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { photoLibraryAccess } from '../../../utils/photoLibraryAccess';
import Toast from 'react-native-toast-message';
import { AdminThemeTokens } from '../../../theme/adminTheme';
import { FIELD_COPY, LOGO_RULES } from '../constants';
import { LogoKind, PendingLogo } from '../models/CompanySettingsTypes';
import { useRemoveCompanyLogo } from '../hooks/useCompanySettings';
import { settingsErrorMessage } from '../services/CompanySettingsService';
import { SettingsButton, SettingsCard, SettingsField, SettingsScreen } from '../components/SettingsUI';

/** Pick an image and apply the web's logo rules (type, 2 MB, 4096 px, 16 MP) before it is uploaded. */
async function pickLogo(): Promise<PendingLogo | null> {
  const permission = await photoLibraryAccess();
  if (!permission.granted) {
    Toast.show({ type: 'error', text1: 'Photo access needed', text2: 'Allow photo access to choose a logo.' });
    return null;
  }
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: false });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const type = (asset.mimeType || '').toLowerCase() || (asset.uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');

  const reject = (message: string) => {
    Toast.show({ type: 'error', text1: 'Logo not accepted', text2: message });
    return null;
  };
  if (!LOGO_RULES.types.includes(type)) return reject('Logo must be a valid PNG, JPG, or GIF image.');
  if (asset.fileSize && asset.fileSize > LOGO_RULES.maxBytes) return reject('Logo file must be less than 2MB.');
  if (asset.width > LOGO_RULES.maxSide || asset.height > LOGO_RULES.maxSide || asset.width * asset.height > LOGO_RULES.maxPixels) {
    return reject('Logo dimensions must be between 1 and 4096 pixels per side, with no more than 16 megapixels.');
  }
  const extension = type === 'image/png' ? 'png' : type === 'image/gif' ? 'gif' : 'jpg';
  return { uri: asset.uri, name: asset.fileName || `logo.${extension}`, type, size: asset.fileSize };
}

function LogoCard({
  t,
  title,
  description,
  current,
  pending,
  emptyText,
  previewHeight,
  readOnly,
  removing,
  onPick,
  onClearPending,
  onRemove,
}: {
  t: AdminThemeTokens;
  title: string;
  description: string;
  current: string | null;
  pending: PendingLogo | null;
  emptyText: string;
  previewHeight: number;
  readOnly: boolean;
  removing: boolean;
  onPick: () => void;
  onClearPending: () => void;
  onRemove: () => void;
}) {
  const shown = pending?.uri ?? current;
  return (
    <SettingsCard t={t} title={title} description={description}>
      <View style={[styles.preview, { borderColor: t.border, minHeight: previewHeight + 32 }]}>
        {shown ? (
          <Image source={{ uri: shown }} style={{ width: '100%', height: previewHeight }} resizeMode="contain" />
        ) : (
          <Text style={{ fontSize: 12, color: t.textMuted, textAlign: 'center' }}>{emptyText}</Text>
        )}
      </View>
      <Text style={{ fontSize: 12, color: t.textMuted }}>
        {pending ? 'New logo selected — tap Save changes to upload it.' : LOGO_RULES.hint}
      </Text>
      {!readOnly ? (
        <View style={styles.actions}>
          <SettingsButton t={t} label={shown ? 'Replace' : 'Upload'} onPress={onPick} flex />
          {pending ? (
            <SettingsButton t={t} label="Undo" onPress={onClearPending} />
          ) : current ? (
            <SettingsButton t={t} label="Remove" danger loading={removing} onPress={onRemove} />
          ) : null}
        </View>
      ) : null}
    </SettingsCard>
  );
}

/** Web "Company Information" card — logos and copyright text. */
export function BrandingSettingsScreen() {
  const remove = useRemoveCompanyLogo();

  // Web RemoveLogo / RemoveCollapsedLogo act immediately (with confirmation).
  const confirmRemove = (kind: LogoKind) =>
    Alert.alert(
      kind === 'company' ? 'Remove company logo?' : 'Remove sidebar logo?',
      kind === 'company' ? 'The logo will be removed from documents and the app header.' : 'The compact sidebar will fall back to the company logo.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            remove.mutate(kind, {
              onSuccess: (res) => Toast.show({ type: 'success', text1: 'Logo removed', text2: res.message }),
              onError: (err) => Toast.show({ type: 'error', text1: 'Couldn’t remove logo', text2: settingsErrorMessage(err) }),
            }),
        },
      ]
    );

  return (
    <SettingsScreen sectionId="branding">
      {({ t, values, errors, submitted, readOnly, data, logos, setField, setLogo }) => (
        <>
          <LogoCard
            t={t}
            title="Company logo"
            description="Appears on quotations, invoices, receipts and the app header."
            current={data.companyLogo}
            pending={logos.company}
            emptyText="No logo uploaded"
            previewHeight={90}
            readOnly={readOnly}
            removing={remove.isPending && remove.variables === 'company'}
            onPick={async () => {
              const logo = await pickLogo();
              if (logo) setLogo('company', logo);
            }}
            onClearPending={() => setLogo('company', null)}
            onRemove={() => confirmRemove('company')}
          />

          <LogoCard
            t={t}
            title="Collapsed sidebar logo"
            description="A compact mark (icon) for the collapsed web sidebar."
            current={data.collapsedLogo}
            pending={logos.collapsed}
            emptyText="Uses the company logo automatically"
            previewHeight={55}
            readOnly={readOnly}
            removing={remove.isPending && remove.variables === 'collapsed'}
            onPick={async () => {
              const logo = await pickLogo();
              if (logo) setLogo('collapsed', logo);
            }}
            onClearPending={() => setLogo('collapsed', null)}
            onRemove={() => confirmRemove('collapsed')}
          />

          <SettingsCard t={t} title="Footer">
            <SettingsField
              t={t}
              label={FIELD_COPY.CopyrightText.label}
              value={values.CopyrightText}
              onChangeText={(v) => setField('CopyrightText', v)}
              placeholder={FIELD_COPY.CopyrightText.placeholder}
              help={FIELD_COPY.CopyrightText.help}
              error={errors.CopyrightText}
              forceError={submitted}
              readOnly={readOnly}
            />
          </SettingsCard>
        </>
      )}
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  preview: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 10, alignItems: 'center', justifyContent: 'center', padding: 16 },
  actions: { flexDirection: 'row', gap: 10 },
});
