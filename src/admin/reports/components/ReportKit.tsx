import React, { memo, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  ScrollView,
  StyleProp,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowDownRight, ArrowLeft, ArrowUpRight, CalendarDays, ChevronRight, Download, Inbox, ListFilter, Minus, WifiOff, X } from 'lucide-react-native';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../theme/adminTheme';
import { KPI_TONES, REPORT_STRINGS, TONES, tint } from '../constants';
import { ReportKpi } from '../models/ReportTypes';
import { indianizeMoneyText, kpiDelta, KpiDelta } from '../utils/reportCalculations';
import { rs, shadow } from './reportStyles';

export function useReportTheme() {
  const { isDark } = useTheme();
  return { t: getAdminTheme(isDark), isDark };
}

/* ── Header ───────────────────────────────────────────────────────────────────────────────── */

export function ReportHeader({
  title,
  subtitle,
  onBack,
  filterCount,
  onFilter,
  onExport,
  exporting,
  right,
}: {
  title: string;
  /** Active period ("Today", "Last 7 days", "24 Nov – 30 Nov"); tapping it opens the Filters sheet. */
  subtitle?: string;
  onBack?: () => void;
  filterCount?: number;
  onFilter?: () => void;
  onExport?: () => void;
  exporting?: boolean;
  right?: React.ReactNode;
}) {
  const router = useRouter();
  const { t } = useReportTheme();
  return (
    <View style={[rs.header, { backgroundColor: t.primaryBg }]}>
      <TouchableOpacity onPress={onBack ?? (() => router.back())} style={[rs.backBtn, { backgroundColor: t.cardBg }]} hitSlop={6} accessibilityLabel="Back">
        <ArrowLeft size={19} color={t.textPrimary} />
      </TouchableOpacity>
      <View style={{ flex: 1 }}>
        <Text style={[rs.headerTitle, { color: t.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <TouchableOpacity onPress={onFilter} disabled={!onFilter} style={[rs.rowCenter, { gap: 5, marginTop: 1 }]} hitSlop={6}>
            <CalendarDays size={12} color={t.brand} />
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: t.brand }} numberOfLines={1}>
              {subtitle}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {right}
      {onExport ? (
        <TouchableOpacity onPress={onExport} disabled={exporting} style={[rs.backBtn, { backgroundColor: t.cardBg }]} accessibilityLabel="Export">
          {exporting ? <ActivityIndicator size="small" color={t.brand} /> : <Download size={18} color={t.textPrimary} />}
        </TouchableOpacity>
      ) : null}
      {onFilter ? (
        <TouchableOpacity
          onPress={onFilter}
          style={[rs.backBtn, { backgroundColor: filterCount ? t.brand : t.cardBg }]}
          accessibilityLabel={REPORT_STRINGS.filters}
        >
          <ListFilter size={18} color={filterCount ? '#fff' : t.textPrimary} />
          {filterCount ? (
            <View style={[rs.dot, { backgroundColor: t.textPrimary }]}>
              <Text style={[rs.dotText, { color: t.primaryBg }]}>{filterCount}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/* ── KPI cards (2 per row) ────────────────────────────────────────────────────────────────── */

export interface KpiItem {
  label: string;
  value: string;
  /** Shown when the card is tapped (the web's KPI note). */
  note?: string;
  delta?: KpiDelta | null;
  color?: string;
}

/** Web KPI → card: value re-grouped the Indian way, "vs previous period" note turned into a ↑/↓ pill. */
export const toKpiItem = (kpi: ReportKpi): KpiItem => {
  const delta = kpiDelta(kpi);
  return {
    label: kpi.label,
    value: indianizeMoneyText(kpi.value),
    note: delta ? undefined : indianizeMoneyText(kpi.note),
    delta,
    color: KPI_TONES[kpi.tone] ?? TONES.blue,
  };
};

function DeltaPill({ delta }: { delta: KpiDelta }) {
  const color = delta.direction === 'up' ? TONES.green : delta.direction === 'down' ? TONES.red : TONES.slate;
  const Icon = delta.direction === 'up' ? ArrowUpRight : delta.direction === 'down' ? ArrowDownRight : Minus;
  return (
    <View style={[rs.delta, { backgroundColor: tint(color, 0.14), marginTop: 8 }]}>
      <Icon size={11} color={color} strokeWidth={3} />
      <Text style={[rs.deltaText, { color }]}>{delta.text}</Text>
    </View>
  );
}

const KpiCard = memo(function KpiCard({ item }: { item: KpiItem }) {
  const { t, isDark } = useReportTheme();
  const [open, setOpen] = useState(false);
  const color = item.color ?? t.brand;
  return (
    <TouchableOpacity
      activeOpacity={item.note ? 0.85 : 1}
      onPress={item.note ? () => setOpen((v) => !v) : undefined}
      style={[rs.kpiCard, { backgroundColor: t.cardBg, borderColor: t.border }, shadow(isDark)]}
    >
      <View style={{ width: 24, height: 4, borderRadius: 2, backgroundColor: color }} />
      <Text style={[rs.kpiValue, { color: t.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {item.value}
      </Text>
      <Text style={[rs.kpiLabel, { color: t.textSecondary }]} numberOfLines={1}>
        {item.label}
      </Text>
      {item.delta ? <DeltaPill delta={item.delta} /> : null}
      {open && item.note ? <Text style={[rs.caption, { color: t.textMuted, marginTop: 6 }]}>{item.note}</Text> : null}
    </TouchableOpacity>
  );
});

export function KpiGrid({ items }: { items: KpiItem[] }) {
  if (!items.length) return null;
  return (
    <View style={rs.kpiGrid}>
      {items.map((item) => (
        <KpiCard key={item.label} item={item} />
      ))}
    </View>
  );
}

/* ── Containers ──────────────────────────────────────────────────────────────────────────── */

export function SectionCard({
  title,
  right,
  children,
  style,
}: {
  title?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { t, isDark } = useReportTheme();
  return (
    <View style={[rs.card, { backgroundColor: t.cardBg, borderColor: t.border }, shadow(isDark), style]}>
      {title ? (
        <View style={[rs.rowBetween, { marginBottom: 14 }]}>
          <Text style={[rs.sectionTitle, { color: t.textPrimary }]}>{title}</Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function SectionLabel({ text, right }: { text: string; right?: React.ReactNode }) {
  const { t } = useReportTheme();
  return (
    <View style={[rs.rowBetween, { marginTop: 6 }]}>
      <Text style={[rs.sectionTitle, { color: t.textPrimary }]}>{text}</Text>
      {right}
    </View>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  const { t } = useReportTheme();
  return (
    <View style={[rs.segment, { backgroundColor: t.inputBg }]}>
      {options.map((option) => {
        const on = option.key === value;
        return (
          <TouchableOpacity
            key={option.key}
            onPress={() => onChange(option.key)}
            style={[rs.segmentItem, on && { backgroundColor: t.cardBg }]}
          >
            <Text style={[rs.segmentText, { color: on ? t.textPrimary : t.textMuted }]} numberOfLines={1}>
              {option.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/* ── List rows ───────────────────────────────────────────────────────────────────────────── */

export function Avatar({ label, color }: { label: string; color: string }) {
  return (
    <View style={[rs.avatar, { backgroundColor: tint(color, 0.16) }]}>
      <Text style={[rs.avatarText, { color }]}>{label}</Text>
    </View>
  );
}

export function Badge({ text, color }: { text: string; color: string }) {
  return (
    <View style={[rs.badge, { backgroundColor: tint(color, 0.14) }]}>
      <Text style={[rs.badgeText, { color }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

export const ListCard = memo(function ListCard({
  leading,
  title,
  subtitle,
  value,
  valueSub,
  valueColor,
  badge,
  onPress,
}: {
  leading?: React.ReactNode;
  title: string;
  subtitle?: string;
  value?: string;
  valueSub?: string;
  valueColor?: string;
  badge?: React.ReactNode;
  onPress?: () => void;
}) {
  const { t, isDark } = useReportTheme();
  return (
    <TouchableOpacity
      activeOpacity={onPress ? 0.8 : 1}
      onPress={onPress}
      disabled={!onPress}
      style={[rs.listCard, { backgroundColor: t.cardBg, borderColor: t.border }, shadow(isDark)]}
    >
      {leading}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[rs.listTitle, { color: t.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[rs.listSub, { color: t.textSecondary }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
        {badge ? <View style={{ marginTop: 6 }}>{badge}</View> : null}
      </View>
      {value ? (
        <View style={{ maxWidth: '42%' }}>
          <Text style={[rs.listValue, { color: valueColor ?? t.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
            {value}
          </Text>
          {valueSub ? (
            <Text style={[rs.listValueSub, { color: t.textMuted }]} numberOfLines={1}>
              {valueSub}
            </Text>
          ) : null}
        </View>
      ) : null}
      {onPress ? <ChevronRight size={16} color={t.textMuted} /> : null}
    </TouchableOpacity>
  );
});

export function ProgressBar({ pct, color, height = 8 }: { pct: number; color: string; height?: number }) {
  const { t } = useReportTheme();
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: t.inputBg, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: '100%', backgroundColor: color, borderRadius: height / 2 }} />
    </View>
  );
}

/** Label / value pairs (row details, snapshots). */
export function DetailList({ items }: { items: { label: string; value?: string | null }[] }) {
  const { t } = useReportTheme();
  return (
    <View>
      {items.map((item, index) => (
        <View
          key={`${item.label}-${index}`}
          style={[
            rs.rowBetween,
            { paddingVertical: 12, gap: 16, borderBottomWidth: index === items.length - 1 ? 0 : 1, borderBottomColor: t.border, alignItems: 'flex-start' },
          ]}
        >
          <Text style={{ fontSize: 13, color: t.textSecondary, flexShrink: 0, maxWidth: '45%' }}>{item.label}</Text>
          <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary, flex: 1, textAlign: 'right' }}>
            {item.value ? indianizeMoneyText(item.value) : '—'}
          </Text>
        </View>
      ))}
    </View>
  );
}

/* ── Bottom sheet ────────────────────────────────────────────────────────────────────────── */

export function BottomSheet({
  visible,
  title,
  onClose,
  onShow,
  children,
  footer,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  onShow?: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { t } = useReportTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onShow={onShow}>
      <View style={rs.overlay}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onClose} />
        <View style={[rs.sheet, { backgroundColor: t.cardBg, paddingBottom: insets.bottom + 16 }]}>
          <View style={[rs.handle, { backgroundColor: t.border }]} />
          <View style={[rs.rowBetween, { marginBottom: 6 }]}>
            <Text style={[rs.sheetTitle, { color: t.textPrimary, flex: 1 }]} numberOfLines={1}>
              {title}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={10} style={[rs.backBtn, { width: 34, height: 34, backgroundColor: t.inputBg }]}>
              <X size={17} color={t.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
          {footer ? <View style={{ marginTop: 14 }}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

export function SheetButtons({
  onReset,
  onApply,
  applyLabel = REPORT_STRINGS.apply,
  resetLabel = REPORT_STRINGS.reset,
  busy,
}: {
  onReset?: () => void;
  onApply: () => void;
  applyLabel?: string;
  resetLabel?: string;
  busy?: boolean;
}) {
  const { t } = useReportTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {onReset ? (
        <TouchableOpacity onPress={onReset} style={[rs.secondaryBtn, { flex: 1, borderColor: t.border }]}>
          <Text style={[rs.secondaryBtnText, { color: t.textPrimary }]}>{resetLabel}</Text>
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity onPress={onApply} disabled={busy} style={[rs.primaryBtn, { flex: 2, backgroundColor: t.brand, opacity: busy ? 0.6 : 1 }]}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={rs.primaryBtnText}>{applyLabel}</Text>}
      </TouchableOpacity>
    </View>
  );
}

/* ── States ──────────────────────────────────────────────────────────────────────────────── */

function Pulse({ style }: { style: StyleProp<ViewStyle> }) {
  const { t } = useReportTheme();
  const [opacity] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[rs.skeleton, { backgroundColor: t.inputBg, opacity }, style]} />;
}

export function ReportSkeleton({ kpis = 4, rows = 4, chart = true }: { kpis?: number; rows?: number; chart?: boolean }) {
  const { t } = useReportTheme();
  const box = { backgroundColor: t.cardBg, borderColor: t.border };
  return (
    <View style={{ gap: 12 }}>
      <View style={rs.kpiGrid}>
        {Array.from({ length: kpis }).map((_, i) => (
          <View key={i} style={[rs.kpiCard, box]}>
            <Pulse style={{ width: 24, height: 4 }} />
            <Pulse style={{ width: '60%', height: 22, marginTop: 12 }} />
            <Pulse style={{ width: '40%', height: 10, marginTop: 8 }} />
          </View>
        ))}
      </View>
      {chart ? (
        <View style={[rs.card, box, { gap: 12 }]}>
          <Pulse style={{ width: '45%', height: 14 }} />
          <Pulse style={{ width: '100%', height: 150, borderRadius: 16 }} />
        </View>
      ) : null}
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={[rs.listCard, box]}>
          <Pulse style={{ width: 40, height: 40, borderRadius: 14 }} />
          <View style={{ flex: 1, gap: 6 }}>
            <Pulse style={{ width: '55%', height: 12 }} />
            <Pulse style={{ width: '35%', height: 10 }} />
          </View>
          <Pulse style={{ width: 50, height: 16 }} />
        </View>
      ))}
    </View>
  );
}

export function EmptyState({ title = REPORT_STRINGS.empty, body = REPORT_STRINGS.emptyHint, icon: Icon = Inbox }: { title?: string; body?: string; icon?: any }) {
  const { t } = useReportTheme();
  return (
    <View style={rs.state}>
      <View style={[rs.stateIcon, { backgroundColor: t.inputBg }]}>
        <Icon size={28} color={t.textMuted} />
      </View>
      <Text style={[rs.stateTitle, { color: t.textPrimary }]}>{title}</Text>
      {body ? <Text style={[rs.stateBody, { color: t.textSecondary }]}>{body}</Text> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useReportTheme();
  return (
    <View style={rs.state}>
      <View style={[rs.stateIcon, { backgroundColor: tint(TONES.red, 0.12) }]}>
        <WifiOff size={28} color={TONES.red} />
      </View>
      <Text style={[rs.stateTitle, { color: t.textPrimary }]}>{REPORT_STRINGS.errorTitle}</Text>
      <Text style={[rs.stateBody, { color: t.textSecondary }]}>{message}</Text>
      {onRetry ? (
        <TouchableOpacity onPress={onRetry} style={[rs.primaryBtn, { backgroundColor: t.brand, marginTop: 10, height: 44 }]}>
          <Text style={rs.primaryBtnText}>{REPORT_STRINGS.retry}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function LoadMoreFooter({ loading }: { loading: boolean }) {
  const { t } = useReportTheme();
  if (!loading) return null;
  return (
    <View style={[rs.rowCenter, { justifyContent: 'center', gap: 8, paddingVertical: 18 }]}>
      <ActivityIndicator size="small" color={t.brand} />
      <Text style={{ fontSize: 12, color: t.textSecondary }}>{REPORT_STRINGS.loadingMore}</Text>
    </View>
  );
}

