import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Image, Linking, PanResponder, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { apiClient } from '../api/apiClient';
import { API_ENDPOINTS } from '../api/endpoints';
import { getApiUrl } from '../api/remoteConfig';
import { useTheme } from '../contexts/ThemeContext';
import { getAdminTheme } from '../theme/adminTheme';
import { isPromotionScreen, markClosed, nextPromotion, Promotion, PromotionFeed, safePromotionUrl, writeShowState } from './promotionRules';

const REFRESH_MS = 60 * 1000;
const SWIPE = 45;

/** Loads the picture first (and learns its shape), so a promotion never opens empty. */
const loadImage = (uri: string) =>
  new Promise<number>((resolve, reject) => Image.getSize(uri, (w, h) => resolve(w > 0 && h > 0 ? w / h : 1), reject));

/**
 * Web tenant advertisement popup. Drawn as a normal view above the screens (not a Modal), so it can never
 * clash with a sheet that is already open.
 */
export default function PromotionPopup({ identity, pathname, paused }: { identity: string; pathname: string; paused: boolean }) {
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { width, height } = useWindowDimensions();
  const [active, setActive] = useState<Promotion | null>(null);
  const [index, setIndex] = useState(0);
  const [ratios, setRatios] = useState<Record<string, number>>({});

  const screenOk = isPromotionScreen(pathname);
  // Read inside async work, after the user may have moved on
  const live = useRef({ screenOk: screenOk && !paused, showing: false, busy: false, lastFetch: 0, clockOffset: 0, mounted: true });
  const promotions = useRef<Promotion[]>([]);
  const dismissed = useRef(new Set<string>());
  useEffect(() => {
    live.current.screenOk = screenOk && !paused;
  }, [screenOk, paused]);

  const imageUrl = useCallback((url: string) => safePromotionUrl(url, getApiUrl()), []);

  const showNext = useCallback(async () => {
    const now = () => Date.now() + live.current.clockOffset;
    const blocked = () => !live.current.mounted || live.current.showing || !live.current.screenOk || AppState.currentState !== 'active';
    if (blocked()) return;
    const next = await nextPromotion(identity, promotions.current, now(), dismissed.current);
    if (!next) return;
    const uri = imageUrl(next.promotion.slides[0].imageUrl);
    if (!uri) return;
    const ratio = await loadImage(uri);
    if (blocked()) return;
    // Counted before it opens: if that can't be saved, the limits can't be kept, so nothing is shown
    await writeShowState(identity, next.promotion, { viewCount: next.state.viewCount + 1, lastShownAt: now() });
    if (blocked()) return;
    live.current.showing = true;
    setRatios((r) => ({ ...r, [uri]: ratio }));
    setIndex(0);
    setActive(next.promotion);
  }, [identity, imageUrl]);

  const refresh = useCallback(async () => {
    if (live.current.busy || live.current.showing || !live.current.screenOk) return;
    live.current.busy = true;
    try {
      if (Date.now() - live.current.lastFetch >= REFRESH_MS) {
        live.current.lastFetch = Date.now();
        const res = await apiClient.get<{ success: boolean; data?: PromotionFeed }>(API_ENDPOINTS.ADVERTISEMENTS.ELIGIBLE);
        const serverNow = Date.parse(res?.data?.serverNowUtc ?? '');
        if (!Number.isFinite(serverNow)) return;
        live.current.clockOffset = serverNow - Date.now();
        promotions.current = Array.isArray(res?.data?.campaigns) ? res.data.campaigns : [];
      }
      await showNext();
    } catch {
      // Older server, offline or storage unavailable: a promotion is never worth an error message
    } finally {
      live.current.busy = false;
    }
  }, [showNext]);

  useEffect(() => {
    const state = live.current;
    state.mounted = true;
    return () => {
      state.mounted = false;
    };
  }, []);

  // On arriving at a landing screen, and when the app comes back to the front
  useEffect(() => {
    if (!screenOk) return;
    const timer = setTimeout(refresh, 800);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [screenOk, pathname, refresh]);

  const close = useCallback(() => {
    if (!active) return;
    const closed = active;
    dismissed.current.add(`${identity}.${closed.id}`);
    live.current.showing = false;
    setActive(null);
    // The waiting time starts when it is closed
    markClosed(identity, closed, Date.now() + live.current.clockOffset)
      .then(() => showNext())
      .catch(() => {});
  }, [active, identity, showNext]);

  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [active, close]);

  const slideCount = active?.slides.length ?? 0;
  const move = (step: number) => setIndex((i) => (i + step + slideCount) % slideCount);
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => slideCount > 1 && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) >= SWIPE) move(g.dx < 0 ? 1 : -1);
    },
  });

  if (!active) return null;

  const slide = active.slides[Math.min(index, slideCount - 1)];
  const uri = imageUrl(slide.imageUrl);
  const link = slide.actionType === 'Link' || slide.actionType === 'Button' ? safePromotionUrl(slide.targetUrl, getApiUrl()) : null;
  const openLink = () => {
    if (!link) return;
    close();
    Linking.openURL(link).catch(() => {});
  };

  const cardWidth = Math.min(440, width - 32);
  const imageHeight = Math.min(cardWidth / ((uri && ratios[uri]) || 1), height * 0.6);

  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close promotion" />
      <View style={[styles.card, { width: cardWidth, maxHeight: height - 80, backgroundColor: t.cardBg }]}>
        <View {...pan.panHandlers}>
          <Pressable
            onPress={slide.actionType === 'Link' && link ? openLink : undefined}
            accessibilityRole={slide.actionType === 'Link' && link ? 'link' : 'image'}
            accessibilityLabel={slide.actionType === 'Link' && link ? `${active.name}. Open link` : active.name}
          >
            {uri ? (
              <Image
                source={{ uri }}
                resizeMode="contain"
                onLoad={(e) => {
                  const { width: w, height: h } = e.nativeEvent.source ?? {};
                  if (w && h) setRatios((r) => (r[uri] ? r : { ...r, [uri]: w / h }));
                }}
                style={{ width: cardWidth, height: imageHeight, backgroundColor: t.inputBg }}
              />
            ) : null}
          </Pressable>
        </View>

        {slideCount > 1 && (
          <View style={styles.pager}>
            <TouchableOpacity onPress={() => move(-1)} style={styles.arrow} accessibilityRole="button" accessibilityLabel="Previous picture">
              <ChevronLeft size={20} color={t.textPrimary} />
            </TouchableOpacity>
            <View style={styles.dots} accessibilityLabel={`Picture ${index + 1} of ${slideCount}`}>
              {active.slides.map((s, i) => (
                <View key={s.id} style={[styles.dot, { backgroundColor: i === index ? t.textPrimary : t.border }]} />
              ))}
            </View>
            <TouchableOpacity onPress={() => move(1)} style={styles.arrow} accessibilityRole="button" accessibilityLabel="Next picture">
              <ChevronRight size={20} color={t.textPrimary} />
            </TouchableOpacity>
          </View>
        )}

        {slide.actionType === 'Button' && link ? (
          <View style={styles.action}>
            <TouchableOpacity onPress={openLink} accessibilityRole="link" style={[styles.cta, { backgroundColor: t.brand }]}>
              <Text style={styles.ctaText}>{slide.buttonText || 'View offer'}</Text>
            </TouchableOpacity>
          </View>
        ) : slide.actionType === 'Text' && slide.promotionalText ? (
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={styles.action}>
            <Text style={{ fontSize: 15, lineHeight: 22, textAlign: 'center', color: t.textPrimary }}>{slide.promotionalText}</Text>
          </ScrollView>
        ) : null}

        <TouchableOpacity onPress={close} style={styles.close} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close promotion">
          <X size={18} color="#ffffff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 50, elevation: 50, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.65)' },
  card: { borderRadius: 18, overflow: 'hidden' },
  close: { position: 'absolute', top: 10, right: 10, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)' },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 7 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  action: { padding: 16, alignItems: 'center' },
  cta: { minHeight: 46, minWidth: 160, borderRadius: 12, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
});
