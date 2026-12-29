import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { ChevronRight } from 'lucide-react-native';
import { tint } from '../constants';
import { rs } from './reportStyles';
import { useReportTheme } from './ReportKit';

/* ── Donut (tap a slice or a legend row to see its value) ────────────────────────────────── */

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  color: string;
  /** Extra line shown when the slice is selected. */
  detail?: string;
}

export function DonutChart({
  slices,
  centerValue,
  centerLabel,
  size = 176,
  stroke = 22,
}: {
  slices: DonutSlice[];
  centerValue: string;
  centerLabel: string;
  size?: number;
  stroke?: number;
}) {
  const { t } = useReportTheme();
  const [selected, setSelected] = useState<string | null>(null);
  const total = slices.reduce((s, x) => s + x.value, 0);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const picked = slices.find((s) => s.key === selected);
  const gap = slices.filter((s) => s.value > 0).length > 1 ? 2 : 0;

  let offset = 0;
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
            <Circle cx={size / 2} cy={size / 2} r={radius} stroke={t.inputBg} strokeWidth={stroke} fill="none" />
            {total > 0 &&
              slices.map((slice) => {
                const length = (slice.value / total) * circumference;
                const dash = Math.max(0, length - gap);
                const node = (
                  <Circle
                    key={slice.key}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={slice.color}
                    strokeWidth={selected && selected !== slice.key ? stroke - 6 : stroke}
                    strokeOpacity={selected && selected !== slice.key ? 0.35 : 1}
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={-offset}
                    strokeLinecap="butt"
                    fill="none"
                    onPress={() => setSelected((cur) => (cur === slice.key ? null : slice.key))}
                  />
                );
                offset += length;
                return node;
              })}
          </G>
        </Svg>
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: stroke + 8 }} pointerEvents="none">
          <Text style={{ fontSize: 24, fontWeight: '800', color: t.textPrimary, letterSpacing: -0.5 }} numberOfLines={1} adjustsFontSizeToFit>
            {picked ? String(picked.value) : centerValue}
          </Text>
          <Text style={{ fontSize: 11, fontWeight: '600', color: t.textMuted, textAlign: 'center' }} numberOfLines={2}>
            {picked ? picked.label : centerLabel}
          </Text>
        </View>
      </View>

      <View style={{ alignSelf: 'stretch', marginTop: 14, gap: 4 }}>
        {slices.map((slice) => {
          const on = selected === slice.key;
          const share = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          return (
            <TouchableOpacity
              key={slice.key}
              onPress={() => setSelected(on ? null : slice.key)}
              style={[rs.rowBetween, { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 12, backgroundColor: on ? tint(slice.color, 0.12) : 'transparent' }]}
            >
              <View style={[rs.rowCenter, { gap: 10, flex: 1 }]}>
                <View style={[rs.legendDot, { backgroundColor: slice.color }]} />
                <Text style={{ fontSize: 13, fontWeight: '600', color: t.textPrimary, flexShrink: 1 }} numberOfLines={1}>
                  {slice.label}
                </Text>
              </View>
              <Text style={{ fontSize: 13, fontWeight: '800', color: t.textPrimary }}>
                {slice.value}
                <Text style={{ fontSize: 11, fontWeight: '600', color: t.textMuted }}>{`  ${share}%`}</Text>
              </Text>
            </TouchableOpacity>
          );
        })}
        {picked?.detail ? <Text style={{ fontSize: 12, color: t.textSecondary, paddingHorizontal: 10, marginTop: 4 }}>{picked.detail}</Text> : null}
      </View>
    </View>
  );
}

/* ── Stacked horizontal bars (tap a row to see the segment values) ───────────────────────── */

export interface BarSegment {
  label: string;
  /** Width in % of the track, computed with the web's own max-based formula. */
  width: number;
  color: string;
  /** Value shown when the row is opened. */
  display: string;
}

export interface BarRow {
  key: string;
  label: string;
  total: string;
  segments: BarSegment[];
  caption?: string;
  onOpen?: () => void;
}

export function StackedBars({ rows, legend }: { rows: BarRow[]; legend: { label: string; color: string }[] }) {
  const { t } = useReportTheme();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <View style={{ gap: 14 }}>
      <View style={[rs.rowCenter, { gap: 14, flexWrap: 'wrap' }]}>
        {legend.map((item) => (
          <View key={item.label} style={[rs.rowCenter, { gap: 6 }]}>
            <View style={[rs.legendDot, { backgroundColor: item.color }]} />
            <Text style={{ fontSize: 11.5, fontWeight: '600', color: t.textSecondary }}>{item.label}</Text>
          </View>
        ))}
      </View>
      {rows.map((row) => {
        const on = open === row.key;
        return (
          <TouchableOpacity key={row.key} activeOpacity={0.85} onPress={() => setOpen(on ? null : row.key)}>
            <View style={[rs.rowBetween, { marginBottom: 7 }]}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: t.textPrimary, flex: 1, paddingRight: 8 }} numberOfLines={1}>
                {row.label}
              </Text>
              <Text style={{ fontSize: 13, fontWeight: '800', color: t.textPrimary }}>{row.total}</Text>
            </View>
            <View style={[rs.barTrack, { backgroundColor: t.inputBg }]}>
              {row.segments.map((segment) => (
                <View key={segment.label} style={{ width: `${Math.max(0, Math.min(100, segment.width))}%`, backgroundColor: segment.color }} />
              ))}
            </View>
            {row.caption && !on ? <Text style={{ fontSize: 11, color: t.textMuted, marginTop: 5 }}>{row.caption}</Text> : null}
            {on ? (
              <View style={[rs.card, { backgroundColor: t.inputBg, borderColor: 'transparent', padding: 12, marginTop: 8, gap: 6 }]}>
                {row.segments.map((segment) => (
                  <View key={segment.label} style={rs.rowBetween}>
                    <View style={[rs.rowCenter, { gap: 8 }]}>
                      <View style={[rs.legendDot, { backgroundColor: segment.color }]} />
                      <Text style={{ fontSize: 12.5, color: t.textSecondary }}>{segment.label}</Text>
                    </View>
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: t.textPrimary }}>{segment.display}</Text>
                  </View>
                ))}
                {row.caption ? <Text style={{ fontSize: 11.5, color: t.textMuted }}>{row.caption}</Text> : null}
                {row.onOpen ? (
                  <TouchableOpacity onPress={row.onOpen} style={[rs.rowCenter, { gap: 4, alignSelf: 'flex-end', marginTop: 2 }]} hitSlop={8}>
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: t.brand }}>Details</Text>
                    <ChevronRight size={14} color={t.brand} />
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/* ── Funnel strip (web "funnel" cards: value + label + rate) ─────────────────────────────── */

export function FunnelSteps({ steps }: { steps: { label: string; value: string; rate?: string; color: string }[] }) {
  const { t } = useReportTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {steps.map((step) => (
        <View key={step.label} style={{ flex: 1, borderRadius: 16, padding: 12, backgroundColor: tint(step.color, 0.1) }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: t.textPrimary }} numberOfLines={1} adjustsFontSizeToFit>
            {step.value}
          </Text>
          <Text style={{ fontSize: 11, fontWeight: '600', color: t.textSecondary, marginTop: 2 }} numberOfLines={2}>
            {step.label}
          </Text>
          {step.rate ? <Text style={{ fontSize: 11.5, fontWeight: '800', color: step.color, marginTop: 6 }}>{step.rate}</Text> : null}
        </View>
      ))}
    </View>
  );
}

/** Small count tiles (web "lifecycle" grid). */
export function StatTiles({ items }: { items: { label: string; value: string | number; color: string }[] }) {
  const { t } = useReportTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {items.map((item) => (
        <View key={item.label} style={{ flexBasis: '31%', flexGrow: 1, borderRadius: 14, padding: 10, backgroundColor: t.inputBg }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: item.color }}>{item.value}</Text>
          <Text style={{ fontSize: 11, fontWeight: '600', color: t.textSecondary, marginTop: 2 }} numberOfLines={2}>
            {item.label}
          </Text>
        </View>
      ))}
    </View>
  );
}
