import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Toast from 'react-native-toast-message';
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2 } from 'lucide-react-native';
import { getApiUrl } from '../../api/remoteConfig';
import { DateTimeFields } from '../../components/DateTimeField';
import { safePromotionUrl } from '../../promotions/promotionRules';
import { AdminThemeTokens } from '../../theme/adminTheme';
import { optimizeImageAsset } from '../../utils/imageOptimizer';
import { CampaignForm, campaignError, IMAGE_TYPES, MAX_IMAGE_BYTES, MAX_SLIDES, newSlide, SlideAction, SlideForm, SlideImage } from './campaignForm';

const ACTIONS: { value: SlideAction; label: string }[] = [
  { value: 'Empty', label: 'Picture only' },
  { value: 'Link', label: 'Tap opens link' },
  { value: 'Button', label: 'Button' },
  { value: 'Text', label: 'Text' },
];

async function pickImage(): Promise<SlideImage | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (result.canceled || !result.assets?.length) return null;
  const picked = result.assets[0];
  const typeOf = (a: ImagePicker.ImagePickerAsset) => (a.mimeType || '').toLowerCase() || (/\.png$/i.test(a.uri) ? 'image/png' : 'image/jpeg');
  // Resizing would freeze an animation
  const asset = ['image/gif', 'image/webp'].includes(typeOf(picked)) ? picked : await optimizeImageAsset(picked);
  const type = typeOf(asset);
  const extension = IMAGE_TYPES[type];
  const problem = !extension ? 'Use a JPG, PNG, GIF or WebP picture.' : (asset.fileSize ?? 0) > MAX_IMAGE_BYTES ? 'The picture must be 8 MB or smaller.' : null;
  if (problem) {
    Toast.show({ type: 'error', text1: 'Picture not accepted', text2: problem });
    return null;
  }
  return { uri: asset.uri, type, name: `slide.${extension}` };
}

export default function CampaignEditor({ t, initial, saving, bottomSpacing, onSave }: {
  t: AdminThemeTokens; initial: CampaignForm; saving: boolean; bottomSpacing: number; onSave: (form: CampaignForm) => void;
}) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  const change = (patch: Partial<CampaignForm>) => {
    setError(null);
    setForm((f) => ({ ...f, ...patch }));
  };
  const changeSlides = (update: (slides: SlideForm[]) => SlideForm[]) => {
    setError(null);
    setForm((f) => ({ ...f, slides: update(f.slides) }));
  };
  const changeSlide = (key: string, patch: Partial<SlideForm>) => changeSlides((slides) => slides.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  const swap = (i: number, j: number) => changeSlides((slides) => {
    const next = [...slides];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  const choosePicture = async (key: string) => {
    try {
      const image = await pickImage();
      if (image) changeSlide(key, { image });
    } catch {
      Toast.show({ type: 'error', text1: 'Couldn’t open your photos', text2: 'Try again.' });
    }
  };

  const removeSlide = (slide: SlideForm, i: number) =>
    Alert.alert(`Remove slide ${i + 1}?`, 'It is removed when you save the campaign.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => changeSlides((slides) => slides.filter((s) => s.key !== slide.key)) },
    ]);

  const submit = () => {
    const problem = campaignError(form);
    setError(problem);
    if (!problem) onSave(form);
  };

  const label = (text: string) => <Text style={[styles.label, { color: t.textSecondary }]}>{text}</Text>;
  const input = (name: string, value: string, onChangeText: (v: string) => void, more: React.ComponentProps<typeof TextInput> = {}) => (
    <View style={{ flex: 1 }}>
      {label(name)}
      <TextInput
        value={value} onChangeText={onChangeText} accessibilityLabel={name} placeholderTextColor={t.textMuted} editable={!saving} {...more}
        style={[styles.input, { borderColor: t.border, backgroundColor: t.inputBg, color: t.textPrimary }, more.multiline ? styles.multiline : null]}
      />
    </View>
  );
  const iconButton = (Icon: typeof Trash2, name: string, onPress: () => void, disabled = false, color = t.textSecondary) => (
    <TouchableOpacity onPress={onPress} disabled={disabled || saving} accessibilityRole="button" accessibilityLabel={name} style={[styles.icon, { opacity: disabled ? 0.3 : 1 }]}>
      <Icon size={18} color={color} />
    </TouchableOpacity>
  );
  const card = [styles.card, { backgroundColor: t.cardBg, borderColor: t.border }];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: bottomSpacing + 16, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={card}>
          {input('Campaign name', form.name, (name) => change({ name }), { maxLength: 160 })}
          <View>
            {label('Starts (India time)')}
            <DateTimeFields date={form.startDate} time={form.startTime} disabled={saving} onChange={(startDate, startTime) => change({ startDate, startTime })} />
          </View>
          <View>
            {label('Ends (India time)')}
            <DateTimeFields date={form.endDate} time={form.endTime} minDate={form.startDate || undefined} disabled={saving} onChange={(endDate, endTime) => change({ endDate, endTime })} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {input('Times per user', form.maxShows, (maxShows) => change({ maxShows }), { keyboardType: 'number-pad', maxLength: 3 })}
            {input('Hours between shows', form.cooldownHours, (cooldownHours) => change({ cooldownHours }), { keyboardType: 'number-pad', maxLength: 4 })}
          </View>
          <View style={styles.between}>
            <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: t.textPrimary }}>Enabled</Text>
            <Switch value={form.isEnabled} disabled={saving} onValueChange={(isEnabled) => change({ isEnabled })} accessibilityLabel="Campaign enabled" trackColor={{ true: t.brand }} />
          </View>
        </View>

        {form.slides.map((slide, i) => {
          const uri = slide.image?.uri ?? safePromotionUrl(slide.existingImageUrl, getApiUrl());
          const usesLink = slide.actionType === 'Link' || slide.actionType === 'Button';
          return (
            <View key={slide.key} style={card}>
              <View style={styles.between}>
                <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: t.textPrimary }}>Slide {i + 1}</Text>
                {iconButton(ArrowUp, `Move slide ${i + 1} up`, () => swap(i, i - 1), i === 0)}
                {iconButton(ArrowDown, `Move slide ${i + 1} down`, () => swap(i, i + 1), i === form.slides.length - 1)}
                {iconButton(Trash2, `Remove slide ${i + 1}`, () => removeSlide(slide, i), form.slides.length === 1, '#dc2626')}
              </View>
              <TouchableOpacity
                onPress={() => choosePicture(slide.key)} disabled={saving} accessibilityRole="button"
                accessibilityLabel={uri ? `Change picture of slide ${i + 1}` : `Choose picture for slide ${i + 1}`}
                style={[styles.picture, { borderColor: t.border, backgroundColor: t.inputBg }]}
              >
                {uri ? <Image source={{ uri }} resizeMode="contain" style={{ width: '100%', height: 180 }} /> : <ImagePlus size={26} color={t.textSecondary} />}
                <Text style={{ fontSize: 13, fontWeight: '600', color: t.textSecondary }}>{uri ? 'Change picture' : 'Choose picture (up to 8 MB)'}</Text>
              </TouchableOpacity>
              <View style={styles.chips}>
                {ACTIONS.map((a) => {
                  const on = slide.actionType === a.value;
                  return (
                    <TouchableOpacity
                      key={a.value} onPress={() => changeSlide(slide.key, { actionType: a.value })} disabled={saving}
                      accessibilityRole="radio" accessibilityState={{ checked: on }}
                      style={[styles.chip, { borderColor: on ? t.brand : t.border, backgroundColor: on ? t.brand : 'transparent' }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '600', color: on ? '#ffffff' : t.textPrimary }}>{a.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {usesLink && input('Link', slide.targetUrl, (targetUrl) => changeSlide(slide.key, { targetUrl }), { placeholder: 'https://…', autoCapitalize: 'none', autoCorrect: false, keyboardType: 'url', maxLength: 1000 })}
              {slide.actionType === 'Button' && input('Button text', slide.buttonText, (buttonText) => changeSlide(slide.key, { buttonText }), { maxLength: 100 })}
              {slide.actionType === 'Text' && input('Text under the picture', slide.promotionalText, (promotionalText) => changeSlide(slide.key, { promotionalText }), { maxLength: 500, multiline: true })}
            </View>
          );
        })}

        {form.slides.length < MAX_SLIDES && (
          <TouchableOpacity onPress={() => changeSlides((s) => [...s, newSlide()])} disabled={saving} accessibilityRole="button" style={[styles.button, { borderWidth: 1, borderColor: t.border, backgroundColor: t.cardBg }]}>
            <Plus size={18} color={t.textPrimary} />
            <Text style={{ fontSize: 15, fontWeight: '600', color: t.textPrimary }}>Add slide</Text>
          </TouchableOpacity>
        )}

        {error ? <Text accessibilityRole="alert" style={{ color: '#dc2626', fontSize: 14, fontWeight: '600' }}>{error}</Text> : null}
        <TouchableOpacity onPress={submit} disabled={saving} accessibilityRole="button" style={[styles.button, { backgroundColor: t.brand, opacity: saving ? 0.6 : 1 }]}>
          {saving ? <ActivityIndicator size="small" color="#ffffff" /> : null}
          <Text style={{ fontSize: 15, fontWeight: '700', color: '#ffffff' }}>{saving ? 'Saving…' : 'Save campaign'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 14 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: { minHeight: 46, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  multiline: { minHeight: 90, paddingTop: 12, textAlignVertical: 'top' },
  between: { flexDirection: 'row', alignItems: 'center' },
  icon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  picture: { borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', minHeight: 110, padding: 12, gap: 8, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, justifyContent: 'center', borderRadius: 20, borderWidth: 1, paddingHorizontal: 14 },
  button: { flexDirection: 'row', minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 8 },
});
