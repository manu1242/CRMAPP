import React, { memo, useEffect, useMemo, useState } from 'react';
import { displayName, hasFullName } from '../../../utils/displayName';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Linking,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Mail,
  Phone,
  CalendarDays,
  Clock,
  ChevronRight,
  UserCog,
  ShieldAlert,
  Briefcase,
  Filter,
} from 'lucide-react-native';
import ScreenHeader from '../../../admin/components/ScreenHeader';
import FilterSheet from '../../../admin/components/FilterSheet';
import { DATE_PRESET_OPTIONS, DatePreset, presetToRange } from '../../../utils/dateRangePresets';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme, AdminThemeTokens } from '../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { useEmployeesQuery, EmployeeItem } from '../../../admin/hooks/useEmployees';

const PAGE_SIZE = 20;

const fmtDate = (v?: string | null) => {
  if (!v) return '-';
  const d = new Date(v);
  return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

/* ── Employee card (web: name, role, status, email, phone, added, last activity, View details) ── */
const EmployeeCard = memo(function EmployeeCard({
  item,
  t,
  onView,
}: {
  item: EmployeeItem;
  t: AdminThemeTokens;
  onView: (e: EmployeeItem) => void;
}) {
  const initial = (displayName(item.fullName, item.username) || '?').charAt(0).toUpperCase();
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={() => onView(item)} style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <View style={styles.row}>
        <View style={[styles.avatar, { backgroundColor: t.inputBg }]}>
          <Text style={{ color: t.textPrimary, fontSize: 16, fontWeight: '800' }}>{initial}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: t.textPrimary }]} numberOfLines={1}>
            {displayName(item.fullName, item.username)}
          </Text>
          <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }} numberOfLines={1}>
            {hasFullName(item.fullName) ? `${item.username} · ` : ''}{item.role || '—'}
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: t.inputBg }]}>
          <View style={[styles.dot, { backgroundColor: item.isActive ? '#10b981' : t.textMuted }]} />
          <Text style={[styles.pillText, { color: t.textPrimary }]}>{item.isActive ? 'Active' : 'Inactive'}</Text>
        </View>
      </View>

      <View style={[styles.grid, { borderTopColor: t.border }]}>
        <TouchableOpacity style={styles.cell} disabled={!item.email} onPress={() => item.email && Linking.openURL(`mailto:${item.email}`)}>
          <Mail size={13} color={t.textMuted} />
          <Text style={[styles.cellText, { color: t.textSecondary }]} numberOfLines={1}>{item.email || '-'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.cell} disabled={!item.phone} onPress={() => item.phone && Linking.openURL(`tel:${item.phone}`)}>
          <Phone size={13} color={t.textMuted} />
          <Text style={[styles.cellText, { color: t.textSecondary }]} numberOfLines={1}>{item.phone || '-'}</Text>
        </TouchableOpacity>
        <View style={styles.cell}>
          <CalendarDays size={13} color={t.textMuted} />
          <Text style={[styles.cellText, { color: t.textSecondary }]}>Added {fmtDate(item.createdDate)}</Text>
        </View>
        <View style={styles.cell}>
          <Clock size={13} color={t.textMuted} />
          <Text style={[styles.cellText, { color: t.textSecondary }]} numberOfLines={1}>
            {item.lastActivity ? fmtDate(item.lastActivity) : 'No activity'}
          </Text>
        </View>
      </View>

      <View style={[styles.footer, { borderTopColor: t.border }]}>
        <Text style={{ flex: 1, fontSize: 12, fontWeight: '600', color: t.textPrimary }}>View details</Text>
        <ChevronRight size={16} color={t.textMuted} />
      </View>
    </TouchableOpacity>
  );
});

/* ── Screen ── */
export default function EmployeesScreen() {
  const router = useRouter();
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState<'' | 'Active' | 'Inactive'>('');
  const [range, setRange] = useState<DatePreset>('all');
  const [page, setPage] = useState(1);
  const [filterOpen, setFilterOpen] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(id);
  }, [searchInput]);

  const filters = useMemo(
    () => {
      const r = presetToRange(range);
      return { search, role, status, fromDate: r.from, toDate: r.to, page, pageSize: PAGE_SIZE };
    },
    [search, role, status, range, page]
  );
  const { data, isLoading, isError, error, refetch, isRefetching, isFetching } = useEmployeesQuery(filters);

  const items = data?.items ?? [];
  const stats = data?.stats;
  const roles = data?.roles ?? [];
  const totalCount = data?.totalCount ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const activeFilterCount = (role ? 1 : 0) + (status ? 1 : 0) + (range !== 'all' ? 1 : 0);
  const hasFilters = !!search || activeFilterCount > 0;

  const resetFilters = () => {
    setRole('');
    setStatus('');
    setRange('all');
    setPage(1);
  };

  // Web Employees "View details" → /employeedetails/{id} (profile, account and documents)
  const openDetails = (e: EmployeeItem) => router.push(`/admin/teammanagement/EmployeeDetails?userId=${e.userId}` as any);

  // Web banner: TOTAL / ACTIVE / INACTIVE (follow the filters) · CUSTOM ROLES
  const Header = (
    <View style={{ gap: 12, marginBottom: 12 }}>
      <View style={styles.statsRow}>
        {[
          { label: 'TOTAL', value: stats?.total ?? 0 },
          { label: 'ACTIVE', value: stats?.active ?? 0 },
          { label: 'INACTIVE', value: stats?.inactive ?? 0 },
          { label: 'ROLES', value: stats?.customRoles ?? 0 },
        ].map((st) => (
          <View key={st.label} style={[styles.stat, { backgroundColor: t.cardBg, borderColor: t.border }]}>
            <Text style={[styles.statValue, { color: t.textPrimary }]}>{st.value}</Text>
            <Text style={[styles.statLabel, { color: t.textSecondary }]} numberOfLines={1}>{st.label}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={{ fontSize: 12, color: t.textSecondary }}>
          {totalCount > 0
            ? `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, totalCount)} of ${totalCount}`
            : 'No employees'}
        </Text>
        {activeFilterCount > 0 && (
          <TouchableOpacity onPress={resetFilters} hitSlop={8}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: t.textSecondary }}>Clear filters</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const Empty = isLoading ? (
    <View style={{ padding: 40, alignItems: 'center' }}>
      <ActivityIndicator size="large" color={t.brand} />
      <Text style={{ color: t.textSecondary, marginTop: 12, fontSize: 13 }}>Loading employees...</Text>
    </View>
  ) : isError ? (
    <View style={[styles.empty, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <ShieldAlert size={34} color={t.textMuted} />
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>Couldn't load employees</Text>
      <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center' }}>
        {(error as any)?.response?.data?.message || 'Something went wrong.'}
      </Text>
    </View>
  ) : (
    <View style={[styles.empty, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <Briefcase size={34} color={t.textMuted} />
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>No employees found</Text>
      <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center' }}>
        {hasFilters ? 'Try adjusting your filters.' : 'Users assigned to custom roles will appear here.'}
      </Text>
    </View>
  );

  const Footer =
    totalPages > 1 ? (
      <View style={[styles.row, { justifyContent: 'space-between', marginTop: 14 }]}>
        <TouchableOpacity
          disabled={page <= 1 || isFetching}
          onPress={() => setPage((p) => Math.max(1, p - 1))}
          style={[styles.pageBtn, { borderColor: t.border, backgroundColor: t.cardBg, opacity: page <= 1 ? 0.5 : 1 }]}
        >
          <Text style={{ fontSize: 12, fontWeight: '600', color: t.textPrimary }}>Prev</Text>
        </TouchableOpacity>
        <Text style={{ fontSize: 12, color: t.textSecondary }}>Page {page} of {totalPages}</Text>
        <TouchableOpacity
          disabled={page >= totalPages || isFetching}
          onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
          style={[styles.pageBtn, { borderColor: t.border, backgroundColor: t.cardBg, opacity: page >= totalPages ? 0.5 : 1 }]}
        >
          <Text style={{ fontSize: 12, fontWeight: '600', color: t.textPrimary }}>Next</Text>
        </TouchableOpacity>
      </View>
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      {/* Shared list header: back · title · filter · search · ⋮ */}
      <ScreenHeader
        title="Employees"
        subtitle={data ? `${totalCount} ${totalCount === 1 ? 'employee' : 'employees'}` : 'Staff assigned to custom roles'}
        actions={[
          { key: 'filter', icon: Filter, label: 'Filters', onPress: () => setFilterOpen(true), active: activeFilterCount > 0, badge: activeFilterCount || undefined },
        ]}
        search={{ value: searchInput, onChangeText: setSearchInput, placeholder: 'Search name, email, phone...' }}
        menu={[{ key: 'manage', label: 'Manage Users', icon: UserCog, onPress: () => router.push('/admin/usemanagement/ManageUsers' as any) }]}
      />

      <FilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        canReset={activeFilterCount > 0}
        onReset={() => { resetFilters(); setFilterOpen(false); }}
        sections={[
          {
            key: 'role',
            title: 'Role',
            options: [{ value: '', label: 'All' }, ...roles.map((r) => ({ value: r, label: r }))],
            selected: role,
            onSelect: (v) => { setRole(v); setPage(1); },
          },
          {
            key: 'status',
            title: 'Status',
            options: [{ value: '', label: 'All' }, { value: 'Active', label: 'Active' }, { value: 'Inactive', label: 'Inactive' }],
            selected: status,
            onSelect: (v) => { setStatus(v as typeof status); setPage(1); },
          },
          {
            key: 'date',
            title: 'Added',
            options: DATE_PRESET_OPTIONS,
            selected: range,
            onSelect: (v) => { setRange(v as DatePreset); setPage(1); },
          },
        ]}
      />

      <FlatList
        data={isLoading || isError ? [] : items}
        keyExtractor={(e) => String(e.userId)}
        renderItem={({ item }) => <EmployeeCard item={item} t={t} onView={openDetails} />}
        ListHeaderComponent={Header}
        ListEmptyComponent={Empty}
        ListFooterComponent={Footer}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpacing + 20, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={[t.brand]} tintColor={t.brand} />}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        windowSize={7}
      />

    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },

  statsRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 2, borderRadius: 14, borderWidth: 1 },
  statValue: { fontSize: 17, fontWeight: '800' },
  statLabel: { fontSize: 9, fontWeight: '700', marginTop: 3, letterSpacing: 0.3 },

  card: { borderRadius: 16, borderWidth: 1, padding: 14 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  name: { fontSize: 15, fontWeight: '700' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, paddingTop: 10, borderTopWidth: 1, rowGap: 8 },
  cell: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8 },
  cellText: { fontSize: 12, flexShrink: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingTop: 10, borderTopWidth: 1 },

  empty: { borderRadius: 16, borderWidth: 1, padding: 28, alignItems: 'center', gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 4 },
  pageBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
});
