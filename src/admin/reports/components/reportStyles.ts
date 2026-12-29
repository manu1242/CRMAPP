import { Platform, StyleSheet } from 'react-native';

/** Layout styles shared by every report screen. Colours always come from adminTheme tokens at render time. */
export const RADIUS = { card: 20, inner: 14, pill: 999 };

export const shadow = (isDark: boolean) =>
  isDark
    ? {}
    : Platform.select({
        ios: { shadowColor: '#0f172a', shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
        android: { elevation: 2 },
        default: {},
      });

export const rs = StyleSheet.create({
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },

  /* Header */
  header: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerTitle: { flex: 1, fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  backBtn: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 6, right: 6, minWidth: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  dotText: { color: '#fff', fontSize: 9, fontWeight: '800' },

  /* Chips */
  chipRow: { paddingHorizontal: 16, gap: 8, paddingBottom: 12 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  chipText: { fontSize: 13, fontWeight: '700' },

  /* Cards */
  card: { borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  sectionTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  caption: { fontSize: 12, fontWeight: '500' },

  /* KPI */
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { flexGrow: 1, flexBasis: '46%', borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, padding: 14, minHeight: 104 },
  kpiValue: { fontSize: 24, fontWeight: '800', letterSpacing: -0.6, marginTop: 10 },
  kpiLabel: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  delta: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 7, paddingVertical: 3, borderRadius: RADIUS.pill, alignSelf: 'flex-start' },
  deltaText: { fontSize: 10.5, fontWeight: '800' },

  /* List rows */
  listCard: { borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', gap: 12 },
  listTitle: { fontSize: 15, fontWeight: '700' },
  listSub: { fontSize: 12, marginTop: 3 },
  listValue: { fontSize: 16, fontWeight: '800', textAlign: 'right' },
  listValueSub: { fontSize: 11, fontWeight: '600', textAlign: 'right', marginTop: 2 },
  avatar: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 14, fontWeight: '800' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill, alignSelf: 'flex-start' },
  badgeText: { fontSize: 10.5, fontWeight: '800' },

  /* Segmented */
  segment: { flexDirection: 'row', borderRadius: RADIUS.inner, padding: 4, gap: 4 },
  segmentItem: { flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentText: { fontSize: 12.5, fontWeight: '700' },

  /* States */
  state: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24, gap: 8 },
  stateIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  stateTitle: { fontSize: 16, fontWeight: '800', textAlign: 'center' },
  stateBody: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  skeleton: { borderRadius: 10 },

  /* Sheets / modals */
  overlay: { flex: 1, backgroundColor: 'rgba(2,6,23,0.55)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, maxHeight: '90%' },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 12 },
  sheetTitle: { fontSize: 18, fontWeight: '800' },
  fieldLabel: { fontSize: 12, fontWeight: '800', marginBottom: 10, marginTop: 20 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 48, borderRadius: RADIUS.inner, marginBottom: 6 },
  search: { flex: 1, height: 46, borderRadius: RADIUS.inner, borderWidth: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },

  /* Buttons */
  primaryBtn: { height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, flexDirection: 'row', gap: 8 },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  secondaryBtn: { height: 50, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, flexDirection: 'row', gap: 8 },
  secondaryBtnText: { fontSize: 15, fontWeight: '700' },
  smallBtn: { height: 34, paddingHorizontal: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  smallBtnText: { fontSize: 12.5, fontWeight: '800' },

  /* Charts */
  barTrack: { height: 10, borderRadius: 5, flexDirection: 'row', overflow: 'hidden' },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
});
