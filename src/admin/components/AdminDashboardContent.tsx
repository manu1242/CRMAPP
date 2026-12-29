import React, { useState, useEffect, useCallback } from 'react';
import { useSafeObserve } from '../../api/observe';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  StyleSheet,
  Dimensions,
  Platform,
  Modal,
  Image,
} from 'react-native';
import Svg, {
  Path,
  Circle,
  Line,
  Text as SvgText,
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
  Rect,
} from 'react-native-svg';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import { useAuthStore } from '../../auth/store/authStore';
import { usePermissions } from '../../authorization/hooks/usePermission';
import { useTheme } from '../../contexts/ThemeContext';
import { getAdminTheme } from '../../theme/adminTheme';
import AppFooter from '../../auth/components/AppFooter';
import { BlurView } from 'expo-blur';
import { LinearGradient as ExpoLinearGradient } from 'expo-linear-gradient';
import {
  Users,
  TrendingUp,
  IndianRupee,
  BarChart3,
  AlertCircle,
  ChevronRight,
  PieChart,
  Wallet,
  Share2,
  Bell,
  ArrowUpRight,
  ArrowDownRight,
  X,
  SlidersHorizontal,
  Plus,
  Check,
  CheckSquare,
  MessageCircle,
  Calendar,
  Sparkles,
  Layers,
  Building2,
  CalendarCheck,
  CheckCircle,
} from 'lucide-react-native';
import {
  dashboardService,
  DashboardData,
} from '../services/dashboardService';
import { useAdminDashboardQuery } from '../hooks/useDashboardQuery';
import DashboardSkeleton from './DashboardSkeleton';
import { NotificationService } from '../../Services/NotificationService';
import { NotificationItem } from '../../authorization/models/Notification';
import { useDashboardScrollHandler } from '../store/useHeaderScrollStore';
import { hasNotificationDestination, navigateToNotification } from '../../utils/notificationNavigator';
import { useResponsive } from '../../hooks/useResponsive';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatCurrency(val: number | string | undefined | null): string {
  const num = typeof val === 'string' ? parseFloat(val) : (val ?? 0);
  const v = isNaN(num) ? 0 : num;
  const sign = v < 0 ? '-' : '';
  const abs = Math.abs(v);
  if (abs >= 10_000_000) return `${sign}₹${Math.round(abs / 10_000_000)}Cr`;
  if (abs >= 100_000) return `${sign}₹${Math.round(abs / 100_000)}L`;
  if (abs >= 1000) return `${sign}₹${Math.round(abs / 1000)}K`;
  return `${sign}₹${Math.round(abs)}`;
}

function formatFullCurrency(val: number | undefined | null): string {
  const v = val ?? 0;
  return `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function getStageColor(stage?: string): string {
  const map: Record<string, string> = {
    'New': '#06b6d4',
    'Office Meeting': '#3b82f6',
    'Site Visit Requested': '#8b5cf6',
    'Site Visit Done': '#a855f7',
    'Quotation': '#f59e0b',
    'Quotation Sent': '#eab308',
    'Negotiation': '#f97316',
    'Booked': '#10b981',
    'Prospect': '#3b82f6',
    'Closed Won': '#10b981',
    'Closed Lost': '#ef4444',
  };
  return map[stage ?? ''] ?? '#64748b';
}

function getPaymentMethodIcon(method?: string): string {
  const m = (method ?? '').toLowerCase();
  if (m.includes('upi')) return '📱';
  if (m.includes('card') || m.includes('credit') || m.includes('debit')) return '💳';
  if (m.includes('cash')) return '💵';
  if (m.includes('bank') || m.includes('neft') || m.includes('rtgs') || m.includes('imps')) return '🏦';
  if (m.includes('cheque') || m.includes('check')) return '📝';
  return '💰';
}

// ─── SVG Area Chart ───────────────────────────────────────────────────────────

interface AreaChartProps {
  data: { label: string; value: number }[];
  width: number;
  height: number;
  color: string;
  gradientId: string;
  subTextColor: string;
}

function AreaChart({ data, width, height, color, gradientId, subTextColor }: AreaChartProps) {
  if (data.length === 0) return null;

  const paddingLeft = 36;
  const paddingRight = 12;
  const paddingTop = 16;
  const paddingBottom = 28;
  const chartW = width - paddingLeft - paddingRight;
  const chartH = height - paddingTop - paddingBottom;

  const maxVal = Math.max(...data.map((d) => d.value), 1);
  const yMax = Math.ceil(maxVal * 1.15) || 1;
  const ySteps = 5;

  const points = data.map((d, i) => ({
    x: paddingLeft + (i / Math.max(data.length - 1, 1)) * chartW,
    y: paddingTop + chartH - (d.value / yMax) * chartH,
  }));

  let linePath = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const cpx1 = (points[i - 1].x + points[i].x) / 2;
    const cpy1 = points[i - 1].y;
    const cpx2 = (points[i - 1].x + points[i].x) / 2;
    const cpy2 = points[i].y;
    linePath += ` C ${cpx1} ${cpy1}, ${cpx2} ${cpy2}, ${points[i].x} ${points[i].y}`;
  }

  const areaPath =
    linePath +
    ` L ${points[points.length - 1].x} ${paddingTop + chartH} L ${points[0].x} ${paddingTop + chartH} Z`;

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <Stop offset="100%" stopColor={color} stopOpacity="0.00" />
        </LinearGradient>
      </Defs>

      {Array.from({ length: ySteps + 1 }).map((_, i) => {
        const yVal = (yMax / ySteps) * i;
        const yPos = paddingTop + chartH - (i / ySteps) * chartH;
        return (
          <React.Fragment key={`y-${i}`}>
            <Line
              x1={paddingLeft}
              y1={yPos}
              x2={width - paddingRight}
              y2={yPos}
              stroke={subTextColor}
              strokeOpacity={0.08}
              strokeWidth={1}
              strokeDasharray="3,4"
            />
            <SvgText
              x={paddingLeft - 8}
              y={yPos + 3.5}
              fontSize={9}
              fontWeight="500"
              fill={subTextColor}
              opacity={0.7}
              textAnchor="end"
            >
              {Math.round(yVal)}
            </SvgText>
          </React.Fragment>
        );
      })}

      <Path d={areaPath} fill={`url(#${gradientId})`} />
      <Path d={linePath} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />

      {points.map((p, i) => (
        <React.Fragment key={i}>
          <Circle cx={p.x} cy={p.y} r={6} fill={color} fillOpacity={0.12} />
          <Circle cx={p.x} cy={p.y} r={3} fill={color} stroke="#fff" strokeWidth={1.5} />
        </React.Fragment>
      ))}

      {data.map((d, i) => (
        <SvgText
          key={`x-${i}`}
          x={points[i].x}
          y={height - 6}
          fontSize={9}
          fontWeight="500"
          fill={subTextColor}
          opacity={0.7}
          textAnchor="middle"
        >
          {d.label}
        </SvgText>
      ))}
    </Svg>
  );
}

// ─── Dual Line Chart ──────────────────────────────────────────────────────────

interface DualLineChartProps {
  data: { label: string; revenue: number; expenses: number }[];
  width: number;
  height: number;
  subTextColor: string;
}

function DualLineChart({ data, width, height, subTextColor }: DualLineChartProps) {
  if (data.length === 0) return null;

  const paddingLeft = 50;
  const paddingRight = 12;
  const paddingTop = 16;
  const paddingBottom = 28;
  const chartW = width - paddingLeft - paddingRight;
  const chartH = height - paddingTop - paddingBottom;

  const maxVal = Math.max(...data.flatMap((d) => [d.revenue, d.expenses]), 1);
  const yMax = Math.ceil(maxVal * 1.15) || 1;
  const ySteps = 5;

  const makePoints = (values: number[]) =>
    values.map((v, i) => ({
      x: paddingLeft + (i / Math.max(values.length - 1, 1)) * chartW,
      y: paddingTop + chartH - (v / yMax) * chartH,
    }));

  const revPoints = makePoints(data.map((d) => d.revenue));
  const expPoints = makePoints(data.map((d) => d.expenses));

  const buildSmoothPath = (pts: { x: number; y: number }[]) => {
    let path = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const cpx1 = (pts[i - 1].x + pts[i].x) / 2;
      const cpy1 = pts[i - 1].y;
      const cpx2 = (pts[i - 1].x + pts[i].x) / 2;
      const cpy2 = pts[i].y;
      path += ` C ${cpx1} ${cpy1}, ${cpx2} ${cpy2}, ${pts[i].x} ${pts[i].y}`;
    }
    return path;
  };

  const revLinePath = buildSmoothPath(revPoints);
  const revAreaPath =
    revLinePath +
    ` L ${revPoints[revPoints.length - 1].x} ${paddingTop + chartH} L ${revPoints[0].x} ${paddingTop + chartH} Z`;

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#10b981" stopOpacity="0.20" />
          <Stop offset="100%" stopColor="#10b981" stopOpacity="0.00" />
        </LinearGradient>
      </Defs>

      {Array.from({ length: ySteps + 1 }).map((_, i) => {
        const yVal = (yMax / ySteps) * i;
        const yPos = paddingTop + chartH - (i / ySteps) * chartH;
        return (
          <React.Fragment key={`y-${i}`}>
            <Line
              x1={paddingLeft}
              y1={yPos}
              x2={width - paddingRight}
              y2={yPos}
              stroke={subTextColor}
              strokeOpacity={0.08}
              strokeWidth={1}
              strokeDasharray="3,4"
            />
            <SvgText
              x={paddingLeft - 8}
              y={yPos + 3.5}
              fontSize={9}
              fontWeight="500"
              fill={subTextColor}
              opacity={0.7}
              textAnchor="end"
            >
              {formatCurrency(yVal)}
            </SvgText>
          </React.Fragment>
        );
      })}

      <Path d={revAreaPath} fill="url(#revGrad)" />
      <Path d={revLinePath} fill="none" stroke="#10b981" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={buildSmoothPath(expPoints)} fill="none" stroke="#ef4444" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />

      {revPoints.map((p, i) => (
        <React.Fragment key={`r-${i}`}>
          <Circle cx={p.x} cy={p.y} r={5} fill="#10b981" fillOpacity={0.15} />
          <Circle cx={p.x} cy={p.y} r={2.5} fill="#10b981" stroke="#fff" strokeWidth={1.5} />
        </React.Fragment>
      ))}
      {expPoints.map((p, i) => (
        <React.Fragment key={`e-${i}`}>
          <Circle cx={p.x} cy={p.y} r={5} fill="#ef4444" fillOpacity={0.15} />
          <Circle cx={p.x} cy={p.y} r={2.5} fill="#ef4444" stroke="#fff" strokeWidth={1.5} />
        </React.Fragment>
      ))}

      {data.map((d, i) => (
        <SvgText
          key={`x-${i}`}
          x={revPoints[i].x}
          y={height - 6}
          fontSize={9}
          fontWeight="500"
          fill={subTextColor}
          opacity={0.7}
          textAnchor="middle"
        >
          {d.label}
        </SvgText>
      ))}
    </Svg>
  );
}

// ─── Modern Circular Donut Chart ───────────────────────────────────────────────

interface DonutChartProps {
  data: { label: string; value: number; color: string }[];
  size: number;
  textColor: string;
  subTextColor: string;
  isDark: boolean;
}

function DonutChart({ data, size = 190, textColor, subTextColor, isDark }: DonutChartProps) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  if (total === 0) return null;

  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const gap = data.length > 1 ? 6 : 0;

  let currentOffset = 0;

  const segments = data.map((d) => {
    const pct = d.value / total;
    const strokeLength = Math.max(0, pct * circumference - gap);
    const offset = currentOffset;
    currentOffset += pct * circumference;
    return {
      ...d,
      pct: Math.round(pct * 100),
      strokeLength,
      offset,
    };
  });

  const centerRadius = radius - strokeWidth / 2 - 8;

  return (
    <View style={{ alignItems: 'center', width: '100%' }}>
      <View style={{ position: 'relative', width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'}
            strokeWidth={strokeWidth}
            fill="none"
          />

          {segments.map((seg, i) => (
            <Circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={seg.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${seg.strokeLength} ${circumference - seg.strokeLength}`}
              strokeDashoffset={-seg.offset}
              strokeLinecap="round"
              fill="none"
            />
          ))}
        </Svg>

        <View
          style={{
            position: 'absolute',
            width: centerRadius * 2,
            height: centerRadius * 2,
            borderRadius: centerRadius,
            backgroundColor: isDark ? '#0C0C0C' : '#ffffff',
            borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
            borderWidth: 1,
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: isDark ? 0.3 : 0.05,
            shadowRadius: 6,
            elevation: 3,
          }}
        >
          <Text style={{ fontSize: 26, fontWeight: '800', color: textColor, letterSpacing: -0.5 }}>
            {total}
          </Text>
          <View
            style={{
              marginTop: 2,
              backgroundColor: isDark ? 'rgba(16,185,129,0.15)' : 'rgba(16,185,129,0.10)',
              paddingHorizontal: 8,
              paddingVertical: 2,
              borderRadius: 8,
            }}
          >
            <Text style={{ fontSize: 9, fontWeight: '700', color: '#10b981', letterSpacing: 0.5 }}>
              TOTAL LEADS
            </Text>
          </View>
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 20, width: '100%' }}>
        {segments.map((d, i) => (
          <View
            key={i}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.05)',
              minWidth: '45%',
              flex: 1,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: d.color,
                }}
              />
              <Text style={{ fontSize: 11, fontWeight: '600', color: textColor }}>
                {d.label}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: textColor }}>
                {d.value}
              </Text>
              <Text style={{ fontSize: 10, fontWeight: '600', color: d.color }}>
                ({d.pct}%)
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

// ─── KPI Stat Card ────────────────────────────────────────────────────────────

interface StatCardProps {
  title: string;
  value: string;
  sub?: string;
  trend?: string;
  trendUp?: boolean;
  icon?: any;
  color: string;
  textColor: string;
  subTextColor: string;
  isDark: boolean;
}

function StatCard({
  title,
  value,
  sub,
  trend,
  trendUp,
  icon: Icon,
  color,
  textColor,
  subTextColor,
  isDark,
}: StatCardProps) {
  const cardBg = isDark ? '#0C0C0C' : '#ffffff';
  const cardBorder = isDark ? '#27272a' : '#e2e8f0';

  return (
    <View
      style={[
        styles.statCard,
        {
          backgroundColor: cardBg,
          borderColor: cardBorder,
          ...Platform.select({
            ios: {
              shadowColor: color,
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: isDark ? 0.15 : 0.06,
              shadowRadius: 12,
            },
            android: { elevation: isDark ? 3 : 1 },
          }),
        },
      ]}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
        <Text style={{ fontSize: 11, fontWeight: '600', color: subTextColor, letterSpacing: 0.3, flex: 1 }} numberOfLines={1}>
          {title}
        </Text>
        {Icon && (
          <View
            style={{
              backgroundColor: `${color}18`,
              borderColor: `${color}28`,
              borderWidth: 1,
              padding: 7,
              borderRadius: 10,
            }}
          >
            <Icon size={14} color={color} />
          </View>
        )}
      </View>

      <Text
        style={{ fontSize: 22, fontWeight: '800', color: textColor, letterSpacing: -0.5, marginBottom: 8 }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        {sub ? (
          <Text style={{ fontSize: 10, color: subTextColor, fontWeight: '400', flex: 1 }} numberOfLines={1}>
            {sub}
          </Text>
        ) : <View />}
        {trend && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 2,
              backgroundColor: trendUp ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
              paddingHorizontal: 6,
              paddingVertical: 3,
              borderRadius: 20,
            }}
          >
            {trendUp
              ? <ArrowUpRight size={10} color="#10b981" />
              : <ArrowDownRight size={10} color="#ef4444" />}
            <Text style={{ fontSize: 10, fontWeight: '700', color: trendUp ? '#10b981' : '#ef4444' }}>
              {trend}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

// ─── Section Header ───────────────────────────────────────────────────────────

interface SectionHeaderProps {
  title: string;
  icon?: any;
  iconColor?: string;
  textColor: string;
  subTextColor: string;
  onViewAll?: () => void;
}

function SectionHeader({ title, icon: Icon, iconColor, textColor, subTextColor, onViewAll }: SectionHeaderProps) {
  const { isDark } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {Icon && (
          <View
            style={{
              backgroundColor: isDark ? `${iconColor ?? '#10b981'}15` : `${iconColor ?? '#10b981'}10`,
              padding: 6,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: isDark ? `${iconColor ?? '#10b981'}25` : `${iconColor ?? '#10b981'}15`,
            }}
          >
            <Icon size={13} color={iconColor ?? '#10b981'} />
          </View>
        )}
        <Text style={{ fontSize: 14, fontWeight: '700', color: textColor, letterSpacing: -0.2 }}>{title}</Text>
      </View>
      {onViewAll && (
        <TouchableOpacity
          onPress={onViewAll}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 3,
            backgroundColor: 'rgba(16,185,129,0.10)',
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: 20,
          }}
          activeOpacity={0.7}
        >
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#10b981' }}>View All</Text>
          <ChevronRight size={11} color="#10b981" />
        </TouchableOpacity>
      )}
    </View>
  );
}

// ─── Pipeline Bar ─────────────────────────────────────────────────────────────

interface PipelineBarProps {
  label: string;
  value: number;
  total: number;
  color: string;
  textColor: string;
  subTextColor: string;
  isDark: boolean;
}

function PipelineBar({ label, value, total, color, textColor, subTextColor, isDark }: PipelineBarProps) {
  const pct = total > 0 ? (value / total) * 100 : 0;
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
        <Text style={{ fontSize: 11, color: textColor, fontWeight: '500', flex: 1 }} numberOfLines={1}>
          {label}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ fontSize: 12, color: color, fontWeight: '700' }}>{value}</Text>
          <View
            style={{
              backgroundColor: `${color}15`,
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: 10,
            }}
          >
            <Text style={{ fontSize: 9, color: color, fontWeight: '700' }}>{Math.round(pct)}%</Text>
          </View>
        </View>
      </View>
      <View
        style={{
          height: 7,
          borderRadius: 4,
          backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            width: `${Math.max(pct, 2)}%`,
            height: '100%',
            borderRadius: 4,
            backgroundColor: color,
            opacity: 0.9,
          }}
        />
      </View>
    </View>
  );
}

// ─── Financial Progress Bar ───────────────────────────────────────────────────

interface FinancialBannerProps {
  totalRevenue: number;
  totalExpenses: number;
  textColor: string;
  subTextColor: string;
  isDark: boolean;
  cardBg: string;
  cardBorder: string;
}

function FinancialBanner({
  totalRevenue,
  totalExpenses,
  textColor,
  subTextColor,
  isDark,
  cardBg,
  cardBorder,
}: FinancialBannerProps) {
  const expPct = totalRevenue > 0 ? Math.min((totalExpenses / totalRevenue) * 100, 100) : 0;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: cardBg,
          borderColor: cardBorder,
          position: 'relative',
          overflow: 'hidden',
          ...Platform.select({
            ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: isDark ? 0.25 : 0.05, shadowRadius: 12 },
            android: { elevation: isDark ? 3 : 1 },
          }),
        },
      ]}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View
            style={{
              backgroundColor: isDark ? 'rgba(239,68,68,0.12)' : 'rgba(239,68,68,0.07)',
              borderColor: isDark ? 'rgba(239,68,68,0.22)' : 'rgba(239,68,68,0.12)',
              borderWidth: 1,
              padding: 9,
              borderRadius: 12,
            }}
          >
            <Wallet size={18} color="#ef4444" />
          </View>
          <View>
            <Text style={{ fontSize: 11, color: subTextColor, fontWeight: '500' }}>Total Expenses</Text>
            <Text style={{ fontSize: 20, fontWeight: '800', color: '#ef4444', marginTop: 2, letterSpacing: -0.4 }}>
              {formatCurrency(totalExpenses)}
            </Text>
          </View>
        </View>

        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontSize: 11, color: subTextColor, fontWeight: '500' }}>Revenue</Text>
          <Text style={{ fontSize: 20, fontWeight: '800', color: '#10b981', marginTop: 2, letterSpacing: -0.4 }}>
            {formatCurrency(totalRevenue)}
          </Text>
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 10, color: subTextColor, fontWeight: '500' }}>Expense Ratio</Text>
          <Text style={{ fontSize: 10, color: expPct > 80 ? '#ef4444' : '#10b981', fontWeight: '700' }}>
            {Math.round(expPct)}%
          </Text>
        </View>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)', overflow: 'hidden' }}>
          <View
            style={{
              width: `${expPct}%`,
              height: '100%',
              borderRadius: 4,
              backgroundColor: expPct > 80 ? '#ef4444' : '#10b981',
            }}
          />
        </View>
      </View>
    </View>
  );
}

export default function AdminDashboardContent() {
  const { width: SCREEN_WIDTH, isSmallPhone } = useResponsive();
  const { isDark } = useTheme();
  const user = useAuthStore((state) => state.user);
  const role = user?.role?.trim()?.toLowerCase() || '';
  const router = useRouter();
  const adminTheme = getAdminTheme(isDark);
  const { hasModuleAccess, isAgent, isManager, isAdmin, isSuperAdmin } = usePermissions();

  const canAccessFinance = (isAdmin || isSuperAdmin || hasModuleAccess('Finance')) && !isAgent;
  const canAccessLeads = isAdmin || isSuperAdmin || hasModuleAccess('Leads & Properties');

  const bgColor = adminTheme.primaryBg;
  const textColor = adminTheme.textPrimary;
  const subTextColor = adminTheme.textSecondary;
  const cardBg = adminTheme.cardBg;
  const cardBorder = adminTheme.border;

  const { markInteractive } = useSafeObserve();

  // Bottom Sheets Visibility States
  const [isNotificationSheetOpen, setIsNotificationSheetOpen] = useState(false);
  const [isQuickActionSheetOpen, setIsQuickActionSheetOpen] = useState(false);

  // Real Notifications State
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);

  useEffect(() => {
    if (isNotificationSheetOpen) {
      setNotificationsLoading(true);
      NotificationService.getNotifications()
        .then((res) => {
          if (res && Array.isArray(res.notifications)) {
            setNotifications(res.notifications);
          } else {
            setNotifications([]);
          }
        })
        .catch(() => setNotifications([]))
        .finally(() => setNotificationsLoading(false));
    }
  }, [isNotificationSheetOpen]);

  const {
    data: queryData,
    isLoading: loading,
    isRefetching: refreshing,
    error: queryError,
    refetch,
  } = useAdminDashboardQuery();

  const handleScroll = useDashboardScrollHandler();

  const data = queryData || null;
  const error = queryError ? queryError.message : null;

  useEffect(() => {
    if (!loading) {
      markInteractive();
    }
  }, [loading, markInteractive]);

  const fetchAll = useCallback((isRefresh = false) => {
    refetch();
  }, [refetch]);

  const chartWidth = SCREEN_WIDTH - 48; // Comfortable padding for iOS cards

  // Real API Chart Data Generation (Monthly Trend)
  const getFilteredChartData = () => {
    if (!data) return [];
    const monthly = (data.monthlyLeads && data.monthlyLeads.length > 0)
      ? data.monthlyLeads
      : (data.monthlyTrend && data.monthlyTrend.length > 0)
        ? data.monthlyTrend
        : [];
    return monthly.map((m) => ({ label: m.month, value: m.count }));
  };

  const currentChartData = getFilteredChartData();
  const currentChartValue = currentChartData.length > 0
    ? currentChartData.reduce((acc, curr) => acc + curr.value, 0)
    : (data?.totalLeads ?? 0);

  const statCards = data
    ? [
      {
        title: isAgent ? 'My Assigned Leads' : 'Total Leads',
        value: `${data.totalLeads}`,
        sub: data.facebookLeads > 0 ? `${data.facebookLeads} Facebook Leads` : 'Active in Workspace',
        icon: Users,
        color: '#10b981',
      },
      ...(canAccessFinance
        ? [
          {
            title: 'Total Revenue',
            value: formatCurrency(data.totalRevenue),
            sub: formatFullCurrency(data.totalRevenue),
            icon: IndianRupee,
            color: '#3b82f6',
          },
          {
            title: 'Net Profit',
            value: formatCurrency(data.totalProfit),
            sub: data.totalProfit >= 0 ? 'Net Income' : 'Net Loss',
            icon: TrendingUp,
            color: data.totalProfit >= 0 ? '#f59e0b' : '#ef4444',
          },
        ]
        : [
          {
            title: 'New Leads Today',
            value: `${data.overview?.newLeadsToday ?? 0}`,
            sub: 'Fresh enquiries',
            icon: TrendingUp,
            color: '#3b82f6',
          },
          {
            title: 'Conversion Rate',
            value: `${data.overview?.conversionRate ?? 0}%`,
            sub: 'Lead win rate',
            icon: CheckCircle,
            color: '#f59e0b',
          },
        ]),
    ]
    : [];

  const quickActions = React.useMemo(() => {
    if (isAgent) {
      return [
        { label: 'My Leads', icon: Users, color: '#3b82f6', route: '/admin/leads' },
        { label: 'My Tasks', icon: CheckSquare, color: '#10b981', route: '/admin/Tasks' },
        { label: 'Properties', icon: Building2, color: '#f59e0b', route: '/admin/properties' },
        { label: 'Attendance', icon: CalendarCheck, color: '#06b6d4', route: '/admin/attendance/AgentAttendance' },
      ];
    }

    const items = [];
    if (hasModuleAccess('Leads & Properties')) {
      items.push({ label: 'Leads List', icon: Users, color: '#3b82f6', route: '/admin/leads' });
    }
    if (isAdmin && hasModuleAccess('User Management')) {
      items.push({ label: 'User Roles', icon: CheckSquare, color: '#10b981', route: '/admin/usemanagement/RolesManagement' });
    }
    if (hasModuleAccess('User Management')) {
      items.push({ label: 'Manage Users', icon: Users, color: '#8b5cf6', route: '/admin/usemanagement/ManageUsers' });
    }
    if (hasModuleAccess('Team Management')) {
      items.push({ label: 'Agent List', icon: Users, color: '#a855f7', route: '/admin/teammanagement/Agent' });
    }
    if (hasModuleAccess('Settings')) {
      items.push({ label: 'Settings', icon: SlidersHorizontal, color: '#f59e0b', route: '/admin/settings' });
    }
    return items.slice(0, 4);
  }, [isAgent, isAdmin, hasModuleAccess]);

  const pipelineTotal = data?.pipeline?.reduce((a, b) => a + b.count, 0) ?? 0;
  const pipelineColors = ['#06b6d4', '#3b82f6', '#8b5cf6', '#a855f7', '#f59e0b', '#10b981'];

  const sourceColors = ['#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ef4444'];
  const sourceDonutData = (data?.sources ?? []).map((s, i) => ({
    label: s.source,
    value: s.count,
    color: sourceColors[i % sourceColors.length],
  }));

  const cardShadow = Platform.select({
    ios: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: isDark ? 0.25 : 0.04,
      shadowRadius: 16,
    },
    android: { elevation: isDark ? 3 : 1 },
  });

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (error && !data) {
    const is401 = error.includes('401') || error.toLowerCase().includes('session expired');
    return (
      <View style={{ flex: 1, backgroundColor: bgColor, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 20,
            backgroundColor: 'rgba(239,68,68,0.10)',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 16,
          }}
        >
          <AlertCircle size={28} color="#ef4444" />
        </View>
        <Text style={{ color: textColor, fontWeight: '700', fontSize: 16, marginBottom: 8 }}>
          {is401 ? 'Session Expired' : 'Failed to Load'}
        </Text>
        <Text style={{ color: subTextColor, fontSize: 13, textAlign: 'center', marginBottom: 24 }}>
          {is401 ? 'Your session has expired. Please log in again.' : error}
        </Text>
        <TouchableOpacity
          onPress={() => {
            if (is401) {
              useAuthStore.getState().logout();
              router.replace('/main-login');
            } else {
              fetchAll();
            }
          }}
          style={{
            backgroundColor: '#10b981',
            paddingHorizontal: 28,
            paddingVertical: 12,
            borderRadius: 14,
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>
            {is401 ? 'Go to Login' : 'Retry'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: bgColor }}>


      <ScrollView
        style={{ flex: 1, backgroundColor: 'transparent' }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 0, paddingBottom: 120, flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchAll(true)}
            colors={['#10b981']}
            tintColor="#10b981"
          />
        }
      >


        <ExpoLinearGradient
          colors={isDark ? ['#000000', '#064e3b'] : [adminTheme.brand, adminTheme.brandHover]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            marginHorizontal: -16,
            borderBottomLeftRadius: 24,
            borderBottomRightRadius: 24,
            padding: 24,
            paddingTop: 28,
            paddingBottom: 28,
            marginBottom: 24,
            position: 'relative',
            overflow: 'hidden',
            shadowColor: '#10b981',
            shadowOffset: { width: 0, height: 10 },
            shadowOpacity: isDark ? 0.3 : 0.15,
            shadowRadius: 20,
            elevation: 8,
          }}
        >
          {/* Subtle Decorative Glows */}
          <View
            style={{
              position: 'absolute',
              right: -30,
              top: -30,
              width: 150,
              height: 150,
              borderRadius: 75,
              backgroundColor: 'rgba(255,255,255,0.08)',
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: -20,
              bottom: -40,
              width: 100,
              height: 100,
              borderRadius: 50,
              backgroundColor: 'rgba(255,255,255,0.04)',
            }}
          />
          <View style={{ position: 'relative' }}>


            <Text style={{ fontSize: 26, fontWeight: '700', color: '#F4F5F5', letterSpacing: -0.6 }}>
              CRM Live Overview
            </Text>
            <Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 8, lineHeight: 20, fontWeight: '400' }}>
              {data
                ? `Tracking ${data.totalLeads} total leads and ${formatCurrency(data.totalRevenue)} revenue recorded in your workspace.`
                : 'Your workspace analytics are live.'}
            </Text>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
              <TouchableOpacity
                onPress={() => router.push('/admin/leads')}
                style={{
                  backgroundColor: '#ffffff',
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 20,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.1,
                  shadowRadius: 8,
                  elevation: 2,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: adminTheme.brandHover }}>Manage Leads</Text>
                <ChevronRight size={14} color={adminTheme.brandHover} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setIsQuickActionSheetOpen(true)}
                style={{
                  backgroundColor: 'rgba(255,255,255,0.15)',
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.22)',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <SlidersHorizontal size={14} color="#ffffff" />
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#ffffff' }}>Quick Panel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ExpoLinearGradient>

        {/* Bento Grid Workspace Metrics */}
        <View style={{ marginBottom: 24 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 12, letterSpacing: -0.2 }}>
            Workspace Metrics
          </Text>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            {/* Left Tall Card - Total Leads */}
            {data && (
              <View
                style={{
                  flex: 1.2,
                  height: 150,
                  backgroundColor: cardBg,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: cardBorder,
                  padding: 18,
                  justifyContent: 'space-between',
                  position: 'relative',
                  overflow: 'hidden',
                  ...cardShadow,
                }}
              >
                <View style={{ paddingTop: 4, zIndex: 1 }}>
                  <Text style={{ fontSize: 13, color: subTextColor, fontWeight: '500' }}>Total Leads</Text>
                  <Text style={{ fontSize: 28, fontWeight: '800', color: textColor, marginTop: 4, letterSpacing: -0.7 }}>
                    {data.totalLeads}
                  </Text>
                  <Text style={{ fontSize: 10, color: subTextColor, fontWeight: '500' }}>
                    📈 {data.facebookLeads} Facebook Leads
                  </Text>
                  <Text style={{ fontSize: 10, color: subTextColor, fontWeight: '500', marginTop: 1 }} numberOfLines={2}>
                    {data.leads99Acres ?? 0} 99acres · {data.magicBricksLeads ?? 0} MagicBricks
                  </Text>
                </View>

                <Image
                  source={require('../../../assets/images/dashlead.png')}
                  style={{
                    position: 'absolute',
                    bottom: -25,
                    right: -15,
                    width: 98,
                    height: 98,
                    opacity: 0.85,
                    resizeMode: 'contain',
                    zIndex: 0,
                  }}
                />
              </View>
            )}

            {/* Right Column - Stacked Cards */}
            {data && (
              <View style={{ flex: 1, gap: 12, height: 150 }}>
                {/* Top Card - Total Revenue */}
                <View
                  style={{
                    flex: 1,
                    backgroundColor: cardBg,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: cardBorder,
                    padding: 14,
                    justifyContent: 'flex-start',
                    position: 'relative',
                    overflow: 'hidden',
                    ...cardShadow,
                  }}
                >
                  <View style={{ gap: 2, zIndex: 1 }}>
                    <Text style={{ fontSize: 11, color: subTextColor, fontWeight: '600' }} numberOfLines={1}>
                      Revenue
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                      <Text style={{ fontSize: 17, fontWeight: '800', color: textColor, letterSpacing: -0.5 }} numberOfLines={1}>
                        {formatCurrency(data.totalRevenue)}
                      </Text>
                    </View>
                  </View>

                  <Image
                    source={require('../../../assets/images/dashrev.png')}
                    style={{
                      position: 'absolute',
                      bottom: -8,
                      right: -4,
                      width: 58,
                      height: 58,
                      opacity: 0.85,
                      resizeMode: 'contain',
                      zIndex: 0,
                    }}
                  />
                </View>

                {/* Bottom Card - Net Profit */}
                <View
                  style={{
                    flex: 1,
                    backgroundColor: cardBg,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: cardBorder,
                    padding: 14,
                    justifyContent: 'flex-start',
                    position: 'relative',
                    overflow: 'hidden',
                    ...cardShadow,
                  }}
                >
                  <View style={{ gap: 2, zIndex: 1 }}>
                    <Text style={{ fontSize: 11, color: subTextColor, fontWeight: '600' }} numberOfLines={1}>
                      Net Profit
                    </Text>
                    <Text style={{ fontSize: 17, fontWeight: '800', color: textColor, letterSpacing: -0.5 }} numberOfLines={1}>
                      {formatCurrency(data.totalProfit)}
                    </Text>
                  </View>

                  <Image
                    source={require('../../../assets/images/dashnet.png')}
                    style={{
                      position: 'absolute',
                      bottom: -8,
                      right: -4,
                      width: 58,
                      height: 58,
                      opacity: 0.85,
                      resizeMode: 'contain',
                      zIndex: 0,
                    }}
                  />
                </View>
              </View>
            )}
          </View>
        </View>

        {/* Interactive Analytics Chart Page */}
        {data && currentChartData.length > 0 && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: cardBg,
                borderColor: cardBorder,
                position: 'relative',
                overflow: 'hidden',
                ...cardShadow,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <View>
                <Text style={{ fontSize: 14, fontWeight: '700', color: textColor }}>Lead Growth Trend</Text>
                <Text style={{ fontSize: 18, fontWeight: '800', color: '#10b981', marginTop: 2 }}>
                  {currentChartValue} <Text style={{ fontSize: 11, color: subTextColor, fontWeight: '400' }}>monthly leads</Text>
                </Text>
              </View>

              <View style={{ backgroundColor: isDark ? 'rgba(16,185,129,0.15)' : 'rgba(16,185,129,0.10)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: '#10b981' }}>
                  Live Trend
                </Text>
              </View>
            </View>

            <View style={{ marginTop: 14 }}>
              <AreaChart
                data={currentChartData}
                width={chartWidth}
                height={170}
                color="#10b981"
                gradientId="leadGrowthGrad"
                subTextColor={subTextColor}
              />
            </View>
          </View>
        )}

        {/* Quick Actions Grid */}
        <View style={{ marginBottom: 24 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 12, letterSpacing: -0.2 }}>
            Quick Actions
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {quickActions.map((action, i) => (
              <TouchableOpacity
                key={i}
                onPress={() => {
                  if (action.route) {
                    router.push(action.route as any);
                  }
                }}
                style={{
                  width: isSmallPhone ? '100%' : (SCREEN_WIDTH - 42) / 2,
                  backgroundColor: cardBg,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: cardBorder,
                  padding: isSmallPhone ? 12 : 16,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: isSmallPhone ? 8 : 12,
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 10,
                    backgroundColor: `${action.color}15`,
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                >
                  <action.icon size={16} color={action.color} />
                </View>
                <Text style={{ fontSize: 12, fontWeight: '600', color: textColor, flex: 1 }} numberOfLines={1}>
                  {action.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Financial Overview Card */}
        {canAccessFinance && data && (
          <FinancialBanner
            totalRevenue={data.totalRevenue}
            totalExpenses={data.totalExpenses}
            textColor={textColor}
            subTextColor={subTextColor}
            isDark={isDark}
            cardBg={cardBg}
            cardBorder={cardBorder}
          />
        )}

        {/* Traffic Sources */}
        {data && data.sources.length > 0 && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: cardBg,
                borderColor: cardBorder,
                position: 'relative',
                overflow: 'hidden',
                ...cardShadow,
              },
            ]}
          >
            <SectionHeader
              title="Traffic Distribution"
              icon={PieChart}
              iconColor="#10b981"
              textColor={textColor}
              subTextColor={subTextColor}
            />
            <View style={{ marginTop: 16, alignItems: 'center' }}>
              <DonutChart
                data={sourceDonutData}
                size={170}
                textColor={textColor}
                subTextColor={subTextColor}
                isDark={isDark}
              />
            </View>
          </View>
        )}

        {/* Sales Pipeline progress */}
        {data && data.pipeline.length > 0 && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: cardBg,
                borderColor: cardBorder,
                position: 'relative',
                overflow: 'hidden',
                ...cardShadow,
              },
            ]}
          >
            <SectionHeader
              title="Pipeline Sales"
              icon={BarChart3}
              iconColor="#3b82f6"
              textColor={textColor}
              subTextColor={subTextColor}
            />
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                marginTop: 12,
                marginBottom: 16,
                backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)',
                padding: 10,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: cardBorder,
              }}
            >
              <Layers size={14} color={subTextColor} />
              <Text style={{ fontSize: 12, color: subTextColor, fontWeight: '500' }}>
                Stage distribution total:{' '}
                <Text style={{ color: textColor, fontWeight: '700' }}>
                  {pipelineTotal > 0 ? pipelineTotal : data.totalLeads}
                </Text>
              </Text>
            </View>
            {data.pipeline.map((item, i) => (
              <PipelineBar
                key={i}
                label={item.stage}
                value={item.count}
                total={pipelineTotal > 0 ? pipelineTotal : data.totalLeads}
                color={pipelineColors[i % pipelineColors.length]}
                textColor={textColor}
                subTextColor={subTextColor}
                isDark={isDark}
              />
            ))}
          </View>
        )}

        {/* Recent Activities Section */}
        {data && data.newLeads.length > 0 && (
          <View style={{ marginBottom: 24 }}>
            <SectionHeader
              title="Recent Lead Activity"
              icon={Users}
              iconColor="#10b981"
              textColor={textColor}
              subTextColor={subTextColor}
              onViewAll={() => router.push('/admin/leads' as any)}
            />
            <View style={{ gap: 10, marginTop: 12 }}>
              {data.newLeads.slice(0, 4).map((lead) => {
                const stageColor = getStageColor(lead.stage);
                return (
                  <View
                    key={lead.leadId}
                    style={{
                      backgroundColor: cardBg,
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: cardBorder,
                      padding: 14,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      position: 'relative',
                      overflow: 'hidden',
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                      <View
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 18,
                          backgroundColor: `${stageColor}15`,
                          justifyContent: 'center',
                          alignItems: 'center',
                        }}
                      >
                        <Users size={16} color={stageColor} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: textColor }} numberOfLines={1}>
                          {lead.name}
                        </Text>
                        <Text style={{ fontSize: 11, color: subTextColor, marginTop: 2 }} numberOfLines={1}>
                          {lead.contact}
                        </Text>
                      </View>
                    </View>

                    <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
                      <View
                        style={{
                          backgroundColor: `${stageColor}12`,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 20,
                          borderWidth: 1,
                          borderColor: `${stageColor}20`,
                          marginBottom: 4,
                        }}
                      >
                        <Text style={{ fontSize: 9, fontWeight: '700', color: stageColor }}>
                          {lead.stage}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 10, color: subTextColor }}>{lead.createdOn}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Recent Transactions Section */}
        {canAccessFinance && data && data.recentTransactions.length > 0 && (
          <View style={{ marginBottom: 24 }}>
            <SectionHeader
              title="Recent Transactions"
              icon={Wallet}
              iconColor="#f59e0b"
              textColor={textColor}
              subTextColor={subTextColor}
            />
            <View style={{ gap: 10, marginTop: 12 }}>
              {data.recentTransactions.slice(0, 4).map((txn, i) => (
                <View
                  key={`${txn.paymentId}-${i}`}
                  style={{
                    backgroundColor: cardBg,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: cardBorder,
                    padding: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 18,
                        backgroundColor: 'rgba(245,158,11,0.12)',
                        justifyContent: 'center',
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 15 }}>{getPaymentMethodIcon(txn.paymentMethod)}</Text>
                    </View>
                    <View>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: textColor }}>
                        {formatFullCurrency(txn.amount)}
                      </Text>
                      <Text style={{ fontSize: 11, color: subTextColor, marginTop: 2 }}>
                        Method: {(txn.paymentMethod ?? 'N/A').toUpperCase()}
                      </Text>
                    </View>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <View
                      style={{
                        backgroundColor: 'rgba(16,185,129,0.12)',
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 20,
                        marginBottom: 4,
                      }}
                    >
                      <Text style={{ fontSize: 9, fontWeight: '700', color: '#10b981' }}>SUCCESS</Text>
                    </View>
                    <Text style={{ fontSize: 10, color: subTextColor }}>{txn.paymentDate}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Dual Line Chart (Revenue vs Expenses) */}
        {canAccessFinance && data && data.revenueExpenses.length > 0 && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: cardBg,
                borderColor: cardBorder,
                position: 'relative',
                overflow: 'hidden',
                ...cardShadow,
              },
            ]}
          >
            <SectionHeader
              title="Revenue vs Expenses"
              icon={IndianRupee}
              iconColor="#10b981"
              textColor={textColor}
              subTextColor={subTextColor}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, marginBottom: 10, paddingLeft: 4 }}>
              {[
                { label: 'Revenue', color: '#10b981' },
                { label: 'Expenses', color: '#ef4444' },
              ].map((leg) => (
                <View
                  key={leg.label}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: `${leg.color}10`,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: `${leg.color}20`,
                  }}
                >
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: leg.color }} />
                  <Text style={{ fontSize: 10, fontWeight: '600', color: textColor }}>{leg.label}</Text>
                </View>
              ))}
            </View>
            <View style={{ marginTop: 6 }}>
              <DualLineChart
                data={data.revenueExpenses.map((m) => ({
                  label: m.month,
                  revenue: m.revenue,
                  expenses: m.expenses,
                }))}
                width={chartWidth}
                height={200}
                subTextColor={subTextColor}
              />
            </View>
          </View>
        )}

        <AppFooter />
      </ScrollView>

      {/* NOTIFICATIONS BOTTOM SHEET SECTION */}
      <BottomSheet
        visible={isNotificationSheetOpen}
        onClose={() => setIsNotificationSheetOpen(false)}
        title="App Notifications"
        isDark={isDark}
      >
        <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
          {notificationsLoading ? (
            <View style={{ padding: 24, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator size="small" color="#10b981" />
            </View>
          ) : notifications.length === 0 ? (
            <View style={{ padding: 24, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 13, color: subTextColor, fontWeight: '500' }}>No notifications available</Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {notifications.map((n, i) => (
                <TouchableOpacity
                  key={n.notificationId ?? n.id ?? i}
                  onPress={async () => {
                    setIsNotificationSheetOpen(false);
                    const notifId = n.notificationId ?? n.id;
                    if (notifId) {
                      NotificationService.markAsRead(notifId).catch(() => { });
                    }
                    await navigateToNotification(n, router);
                  }}
                  activeOpacity={0.7}
                  style={{
                    backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                    padding: 14,
                    borderRadius: 12,
                    flexDirection: 'row',
                    gap: 12,
                    alignItems: 'center',
                  }}
                >
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: n.isRead ? '#64748b' : '#10b981' }} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: textColor }}>{n.title}</Text>
                    {n.message ? (
                      <Text style={{ fontSize: 11, color: subTextColor, marginTop: 2 }}>{n.message}</Text>
                    ) : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                      {n.createdOnFormatted || n.createdOn ? (
                        <Text style={{ fontSize: 10, color: subTextColor }}>
                          {n.createdOnFormatted || n.createdOn}
                        </Text>
                      ) : <View />}
                      {hasNotificationDestination(n) && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                          <Text style={{ fontSize: 10, color: '#10b981', fontWeight: '600' }}>View Details</Text>
                          <ChevronRight size={10} color="#10b981" />
                        </View>
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>
      </BottomSheet>

      {/* QUICK ACTIONS PANEL BOTTOM SHEET */}
      <BottomSheet
        visible={isQuickActionSheetOpen}
        onClose={() => setIsQuickActionSheetOpen(false)}
        title="Admin Quick Shortcuts"
        isDark={isDark}
      >
        <View style={{ gap: 10 }}>
          {(isAgent
            ? [
              { label: 'My Assigned Leads', action: () => router.push('/admin/leads' as any) },
              { label: 'My Tasks', action: () => router.push('/admin/Tasks' as any) },
              { label: 'Properties Portfolio', action: () => router.push('/admin/properties' as any) },
              { label: 'My Attendance', action: () => router.push('/admin/attendance/AgentAttendance' as any) },
            ]
            : [
              ...(hasModuleAccess('Leads & Properties') ? [{ label: 'Create New Lead', action: () => router.push('/admin/leads' as any) }] : []),
              ...(hasModuleAccess('User Management') ? [{ label: 'Manage All System Users', action: () => router.push('/admin/usemanagement/ManageUsers' as any) }] : []),
              ...(isAdmin && hasModuleAccess('User Management') ? [{ label: 'Manage Roles & Access Control', action: () => router.push('/admin/usemanagement/RolesManagement' as any) }] : []),
              ...(hasModuleAccess('Settings') ? [{ label: 'System Preferences', action: () => router.push('/admin/settings' as any) }] : []),
            ]
          ).map((act, i) => (
            <TouchableOpacity
              key={i}
              onPress={() => {
                setIsQuickActionSheetOpen(false);
                act.action();
              }}
              style={{
                backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                borderColor: cardBorder,
                borderWidth: 1,
                padding: 14,
                borderRadius: 12,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 13, color: textColor, fontWeight: '600' }}>{act.label}</Text>
              <ChevronRight size={16} color={subTextColor} />
            </TouchableOpacity>
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}

// ─── BOTTOM SHEET COMPONENT ──────────────────────────────────────────────────
interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  isDark: boolean;
}

function BottomSheet({ visible, onClose, title, children, isDark }: BottomSheetProps) {
  const adminTheme = getAdminTheme(isDark);
  const cardBg = adminTheme.cardBg;
  const borderCol = adminTheme.border;
  const textColor = adminTheme.textPrimary;

  return (
    <Modal visible={visible} animationType="slide" transparent={true}>
      <TouchableOpacity
        activeOpacity={1}
        onPress={onClose}
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.65)',
          justifyContent: 'flex-end',
        }}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={{
            backgroundColor: cardBg,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderWidth: 1,
            borderColor: borderCol,
            paddingTop: 10,
            paddingHorizontal: 20,
            paddingBottom: 40,
            maxHeight: '80%',
          }}
        >
          {/* Drag Indicator */}
          <View
            style={{
              width: 36,
              height: 4,
              borderRadius: 2,
              backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.15)',
              alignSelf: 'center',
              marginBottom: 16,
            }}
          />

          {/* Header */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: textColor, letterSpacing: -0.3 }}>{title}</Text>
            <TouchableOpacity onPress={onClose} style={{ padding: 4 }}>
              <X size={20} color={isDark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.5)'} />
            </TouchableOpacity>
          </View>

          {/* Body Content */}
          {children}
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
});
