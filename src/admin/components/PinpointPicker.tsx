import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Image, Linking, PanResponder, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { MapPin, Minus, Plus, Search } from 'lucide-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { getAdminTheme } from '../../theme/adminTheme';
import { DEFAULT_CENTER, LatLng, MAX_ZOOM, MIN_ZOOM, pan, visibleTiles } from '../../utils/mapTiles';
import { locationService, MapPlace } from '../services/locationService';
import { FormLabel } from './FormSelect';

export interface Pinpoint {
  latitude: number;
  longitude: number;
  address: string;
}

const MAP_HEIGHT = 240;
// OpenStreetMap refuses tile requests that don't say which app they come from.
const TILE_HEADERS = { 'User-Agent': 'CRM-Mobile-App/1.0 (property pinpoint map)' };

/**
 * Search + map of the web property form. The pin stays in the middle and the map moves under it. Drawn from
 * OpenStreetMap tiles in plain JS, so it needs no native map library (and can ship as an OTA update).
 */
export function PinpointPicker({ value, searchHint, postalCode, onChange, required }: {
  value: Pinpoint | null;
  /** Searched when the search box is empty, as on the web (the property's Location). */
  searchHint?: string;
  postalCode?: string;
  /** `place` comes with it when the point's address was found. */
  onChange: (pinpoint: Pinpoint, place?: MapPlace) => void;
  required?: boolean;
}) {
  const t = getAdminTheme(useTheme().isDark);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MapPlace[]>([]);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [center, setCenter] = useState<LatLng>(value ?? DEFAULT_CENTER);
  const [zoom, setZoom] = useState(value ? 16 : 12);
  const [width, setWidth] = useState(0);
  const [offset] = useState(() => new Animated.ValueXY());
  const lookup = useRef(0);

  // A pinpoint chosen here already has the map on it; this follows one that was loaded later (edit form).
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    if (value && (value.latitude !== center.latitude || value.longitude !== center.longitude)) {
      setCenter(value);
      setZoom(16);
    }
  }

  const choosePoint = async (point: LatLng) => {
    const id = ++lookup.current;
    const coordinates = `${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}`;
    setResults([]);
    setBusy(false);
    setStatus({ text: 'Pin selected. Looking up its address...' });
    // Usable at once: like the web, the coordinates stand in until (or unless) an address is found.
    onChange({ ...point, address: coordinates });
    const place = await locationService.addressOf(point.latitude, point.longitude).catch(() => null);
    if (id !== lookup.current) return;
    if (place?.displayName) {
      onChange({ ...point, address: place.displayName }, place);
      setStatus(null);
    } else {
      setStatus({ text: 'Address not found. The selected coordinates will be saved.', error: true });
    }
  };

  const search = async () => {
    const text = query.trim() || searchHint?.trim() || '';
    if (text.length < 3) {
      setStatus({ text: 'Enter at least 3 characters to search.', error: true });
      return;
    }
    const id = ++lookup.current;
    setBusy(true);
    setResults([]);
    setStatus(null);
    try {
      const found = await locationService.search(text, postalCode);
      if (id !== lookup.current) return;
      setResults(found);
      setStatus(found.length
        ? { text: 'Choose the matching address, then move the map if needed.' }
        : { text: 'No matching places found. Try another address or pincode.', error: true });
    } catch {
      if (id === lookup.current) setStatus({ text: 'Location search failed. Please try again.', error: true });
    } finally {
      if (id === lookup.current) setBusy(false);
    }
  };

  const choosePlace = (place: MapPlace) => {
    lookup.current++;
    const point = { latitude: place.latitude, longitude: place.longitude };
    setResults([]);
    setStatus(null);
    setQuery('');
    setCenter(point);
    setZoom(16);
    onChange({ ...point, address: place.displayName }, place);
  };

  const zoomBy = (step: number) => setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z + step)));

  // One responder for the whole life of the map: a new one in the middle of a drag would lose its position.
  const finishDrag = useRef((_dx: number, _dy: number) => {});
  useEffect(() => {
    finishDrag.current = (dx, dy) => {
      const point = pan(center, zoom, dx, dy);
      setCenter(point);
      void choosePoint(point);
    };
  });
  // The tiles have moved to the new centre, so the drag's own offset goes back to zero in the same frame.
  useLayoutEffect(() => { offset.setValue({ x: 0, y: 0 }); }, [center, offset]);

  // eslint-disable-next-line react-hooks/refs -- finishDrag is read when a drag ends, never during render
  const [responder] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
    onPanResponderTerminationRequest: () => false, // the page must not scroll while the map is dragged
    onPanResponderMove: (_, g) => offset.setValue({ x: g.dx, y: g.dy }),
    onPanResponderRelease: (_, g) => finishDrag.current(g.dx, g.dy),
    onPanResponderTerminate: () => offset.setValue({ x: 0, y: 0 }),
  }));

  const tiles = useMemo(() => (width ? visibleTiles(center, zoom, width, MAP_HEIGHT) : []), [center, zoom, width]);
  useEffect(() => () => { lookup.current++; }, []); // a late answer must not reach a closed form

  const box = { backgroundColor: t.inputBg, borderColor: t.border };
  return (
    <View>
      <FormLabel text="Map Pinpoint" required={required} />
      <View style={styles.row}>
        <TextInput
          style={[styles.input, box, { color: t.textPrimary }]}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={search}
          returnKeyType="search"
          placeholder="Search map location"
          placeholderTextColor={t.textMuted}
        />
        <TouchableOpacity
          onPress={search}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Search map location"
          style={[styles.search, box]}
        >
          {busy ? <ActivityIndicator size="small" color={t.textSecondary} /> : <Search size={18} color={t.textPrimary} />}
        </TouchableOpacity>
      </View>

      {results.length > 0 && (
        <View style={[styles.results, { backgroundColor: t.cardBg, borderColor: t.border }]}>
          {results.map((place, index) => (
            <TouchableOpacity
              key={`${place.latitude},${place.longitude},${index}`}
              onPress={() => choosePlace(place)}
              style={[styles.result, { borderBottomColor: t.border }]}
            >
              <Text style={{ color: t.textPrimary, fontSize: 13 }}>{place.displayName}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View
        style={[styles.map, { borderColor: t.border }]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessibilityLabel="Map. Drag it to put the pin on the property."
        {...responder.panHandlers}
      >
        <Animated.View style={[StyleSheet.absoluteFill, { transform: offset.getTranslateTransform() }]}>
          {tiles.map((tile) => (
            <Image
              key={tile.key}
              source={{ uri: tile.url, headers: TILE_HEADERS }}
              fadeDuration={0}
              style={[styles.tile, { left: tile.left, top: tile.top }]}
            />
          ))}
        </Animated.View>
        <View pointerEvents="none" style={styles.pin}>
          <MapPin size={36} color="#ffffff" fill={value ? '#dc2626' : '#64748b'} />
        </View>
        <View style={styles.zoom}>
          <TouchableOpacity onPress={() => zoomBy(1)} accessibilityRole="button" accessibilityLabel="Zoom in" style={styles.zoomButton}>
            <Plus size={18} color="#0f172a" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => zoomBy(-1)} accessibilityRole="button" accessibilityLabel="Zoom out" style={styles.zoomButton}>
            <Minus size={18} color="#0f172a" />
          </TouchableOpacity>
        </View>
        <Text style={styles.credit} onPress={() => { void Linking.openURL('https://www.openstreetmap.org/copyright'); }}>
          © OpenStreetMap
        </Text>
      </View>

      <Text style={[styles.note, { color: value ? t.textPrimary : t.textSecondary }]}>
        {value ? value.address : 'Search for the property, or drag the map to put the pin on it.'}
      </Text>
      {status ? <Text style={[styles.note, { color: status.error ? '#ef4444' : t.textSecondary }]}>{status.text}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, minHeight: 44, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 14 },
  search: { width: 44, height: 44, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  results: { marginTop: 4, borderRadius: 10, borderWidth: 1 },
  result: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  map: { height: MAP_HEIGHT, marginTop: 8, borderRadius: 10, borderWidth: 1, overflow: 'hidden', backgroundColor: '#e5e7eb' },
  tile: { position: 'absolute', width: 256, height: 256 },
  // The tip of the pin, not its middle, is on the centre of the map.
  pin: { position: 'absolute', left: '50%', top: '50%', marginLeft: -18, marginTop: -33 },
  zoom: { position: 'absolute', right: 8, top: 8, gap: 6 },
  zoomButton: { width: 40, height: 40, borderRadius: 8, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', elevation: 2 },
  credit: { position: 'absolute', right: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 2, fontSize: 10, color: '#334155', backgroundColor: 'rgba(255,255,255,0.8)' },
  note: { fontSize: 12, marginTop: 6 },
});
