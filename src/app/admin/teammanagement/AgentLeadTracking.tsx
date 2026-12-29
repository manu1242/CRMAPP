import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  Modal,
  Linking,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import {
  Search,
  X,
  Users,
  Phone,
  Mail,
  MapPin,
  CalendarClock,
  CalendarPlus,
  Tag,
  Activity,
  ChevronRight,
  ChevronLeft,
  Check,
  UserX,
  ShieldAlert,
  Filter,
} from 'lucide-react-native';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme, AdminThemeTokens } from '../../../theme/adminTheme';
import { useAgentLeadTracking, useAssignAgentLead } from '../../../admin/hooks/useAgentTracking';
import { AgentTrackingAgent, AgentTrackingLead } from '../../../admin/models/AgentTrackingTypes';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import ScreenHeader from '../../../admin/components/ScreenHeader';
import FilterSheet, { FilterSheetSection } from '../../../admin/components/FilterSheet';
import { DATE_PRESET_OPTIONS, DatePreset, presetToRange } from '../../../utils/dateRangePresets';

const PAGE_SIZE = 15;
const DANGER = '#ef4444';

const initials = (name?: string) =>
  (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

const fmtDate = (v?: string | null) => {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
// Web: overdue = follow-up date/time already passed
const isOverdue = (v?: string | null) => {
  if (!v) return false;
  const d = new Date(v);
  return !isNaN(d.getTime()) && d.getTime() < Date.now();
};

/* ── Lead card ─────────────────────────────────────────────────────── */
const LeadCard = memo(function LeadCard({
  lead,
  t,
  canAssign,
  onOpen,
  onReassign,
}: {
  lead: AgentTrackingLead;
  t: AdminThemeTokens;
  canAssign: boolean;
  onOpen: (id: number) => void;
  onReassign: (lead: AgentTrackingLead) => void;
}) {
  const followUp = fmtDate(lead.followUpDate);
  const overdue = isOverdue(lead.followUpDate);
  const assigned = lead.assignedAgentId != null && lead.assignedAgentName !== 'Unassigned';
  const hasPhone = !!lead.contact && lead.contact !== '-';

  const Info = ({ icon, value }: { icon: React.ReactNode; value: string }) => (
    <View style={styles.infoItem}>
      {icon}
      <Text style={[styles.infoText, { color: t.textSecondary }]} numberOfLines={1}>
        {value || '-'}
      </Text>
    </View>
  );

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onOpen(lead.leadId)}
      style={[styles.card, { backgroundColor: t.cardBg, borderColor: t.border }]}
    >
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={[styles.leadName, { color: t.textPrimary }]} numberOfLines={1}>
            {lead.name || 'Unnamed Lead'}
          </Text>
          <Text style={{ fontSize: 12, color: t.textMuted, marginTop: 2 }}>
            Lead #{lead.leadId} · {lead.contact || '-'}
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: t.inputBg }]}>
          <Text style={[styles.pillText, { color: t.textPrimary }]} numberOfLines={1}>
            {lead.stage || 'New'}
          </Text>
        </View>
      </View>

      {/* Web list columns: Email, Source, Location, Created, Status */}
      <View style={styles.infoGrid}>
        <Info icon={<Mail size={12} color={t.textMuted} />} value={lead.email} />
        <Info icon={<Tag size={12} color={t.textMuted} />} value={lead.source} />
        <Info icon={<MapPin size={12} color={t.textMuted} />} value={lead.location} />
        <Info icon={<CalendarPlus size={12} color={t.textMuted} />} value={fmtDate(lead.createdOn) || '-'} />
        <Info icon={<Activity size={12} color={t.textMuted} />} value={lead.status} />
      </View>

      {/* Next follow-up — red text only when overdue */}
      <View style={[styles.followUp, { backgroundColor: t.inputBg }]}>
        <CalendarClock size={13} color={overdue ? DANGER : t.textMuted} />
        <Text style={{ fontSize: 12, fontWeight: '600', color: overdue ? DANGER : followUp ? t.textPrimary : t.textMuted }}>
          Next follow-up: {followUp || 'Not scheduled'}
          {overdue ? ' · Overdue' : ''}
        </Text>
      </View>

      <View style={[styles.footer, { borderTopColor: t.border }]}>
        <View style={[styles.rowCenter, { flex: 1, gap: 8 }]}>
          <View style={[styles.avatar, { backgroundColor: t.inputBg }]}>
            {assigned ? (
              <Text style={{ fontSize: 10, fontWeight: '800', color: t.textPrimary }}>{initials(lead.assignedAgentName)}</Text>
            ) : (
              <UserX size={12} color={t.textMuted} />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 10, color: t.textMuted }}>Assigned</Text>
            <Text style={{ fontSize: 12, fontWeight: '700', color: assigned ? t.textPrimary : t.textMuted }} numberOfLines={1}>
              {lead.assignedAgentName || 'Unassigned'}
            </Text>
          </View>
        </View>

        {hasPhone && (
          <TouchableOpacity
            onPress={() => Linking.openURL(`tel:${lead.contact}`)}
            style={[styles.iconBtn, { borderColor: t.border }]}
            hitSlop={6}
            accessibilityLabel={`Call ${lead.name}`}
          >
            <Phone size={14} color={t.textPrimary} />
          </TouchableOpacity>
        )}
        {canAssign && lead.canReassign !== false && (
          <TouchableOpacity onPress={() => onReassign(lead)} style={[styles.ghostBtn, { borderColor: t.border }]}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: t.textPrimary }}>Reassign</Text>
          </TouchableOpacity>
        )}
        <ChevronRight size={16} color={t.textMuted} />
      </View>
    </TouchableOpacity>
  );
});

/* ── Screen ────────────────────────────────────────────────────────── */
export default function AgentLeadTrackingScreen() {
  const router = useRouter();
  const { isDark } = useTheme();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  // Web: an agent's name links to /leads/agenttracking?executiveId=… (opens filtered to that agent)
  const params = useLocalSearchParams<{ executiveId?: string }>();
  const linkedExecutiveId = Number(params.executiveId) > 0 ? Number(params.executiveId) : undefined;

  const [executiveId, setExecutiveId] = useState<number | undefined>(linkedExecutiveId);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [stage, setStage] = useState('All');
  const [source, setSource] = useState('All');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [page, setPage] = useState(1);
  const [filterOpen, setFilterOpen] = useState(false);

  const [reassignLead, setReassignLead] = useState<AgentTrackingLead | null>(null);
  const [reassignTo, setReassignTo] = useState<number | null>(null);
  const [agentSearch, setAgentSearch] = useState('');

  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(id);
  }, [searchInput]);

  const range = presetToRange(datePreset);
  const { data: res, isLoading, isError, error, isRefetching, isFetching, refetch } = useAgentLeadTracking({
    executiveId,
    search: search || undefined,
    stage,
    source,
    createdFrom: range.from,
    createdTo: range.to,
    page,
    pageSize: PAGE_SIZE,
  });
  const assignMutation = useAssignAgentLead();

  const d = res?.data;
  const agents: AgentTrackingAgent[] = d?.agents || [];
  const leads: AgentTrackingLead[] = d?.items || [];
  const totalCount = d?.totalCount || 0;
  const totalPages = d?.totalPages || 1;
  const canAssign = d?.canAssignLeads ?? false;
  const canSelectEmployees = d?.canSelectEmployees ?? agents.length > 0;
  const stats = d?.stats;

  const activeFilterCount =
    (executiveId !== undefined ? 1 : 0) + (stage !== 'All' ? 1 : 0) + (source !== 'All' ? 1 : 0) + (datePreset !== 'all' ? 1 : 0);

  const openLead = useCallback((id: number) => router.push(`/admin/leads/${id}` as any), [router]);
  const openReassign = useCallback((lead: AgentTrackingLead) => {
    setReassignLead(lead);
    setReassignTo(lead.assignedAgentId);
    setAgentSearch('');
  }, []);

  const resetFilters = () => {
    setExecutiveId(undefined);
    setStage('All');
    setSource('All');
    setDatePreset('all');
    setPage(1);
  };

  const selectedAgent = agents.find((a) => a.userId === executiveId);

  const filteredAgents = useMemo(() => {
    const q = agentSearch.trim().toLowerCase();
    return q ? agents.filter((a) => a.name.toLowerCase().includes(q)) : agents;
  }, [agents, agentSearch]);

  const confirmReassign = () => {
    if (!reassignLead) return;
    assignMutation.mutate(
      { leadId: reassignLead.leadId, agentId: reassignTo },
      {
        onSuccess: (r: any) => {
          Toast.show({ type: 'success', text1: 'Assignment Updated', text2: r?.message || 'Lead reassigned.' });
          setReassignLead(null);
        },
        onError: (err: any) =>
          Toast.show({ type: 'error', text1: 'Error', text2: err.response?.data?.message || 'Failed to update assignment' }),
      }
    );
  };

  // Web filters: team member (only with "Assign employees"), lead stage, lead source, created date range
  const filterSections: FilterSheetSection[] = [
    ...(canSelectEmployees && agents.length
      ? [
          {
            key: 'member',
            title: 'Team member',
            options: [{ value: '', label: 'All' }, ...agents.map((a) => ({ value: String(a.userId), label: a.name }))],
            selected: executiveId !== undefined ? String(executiveId) : '',
            onSelect: (v: string) => { setExecutiveId(v ? Number(v) : undefined); setPage(1); },
          },
        ]
      : []),
    {
      key: 'stage',
      title: 'Lead stage',
      options: ['All', ...(d?.stages ?? [])].map((s) => ({ value: s, label: s })),
      selected: stage,
      onSelect: (v) => { setStage(v); setPage(1); },
    },
    ...((d?.sources ?? []).length
      ? [
          {
            key: 'source',
            title: 'Lead source',
            options: ['All', ...(d?.sources ?? [])].map((s) => ({ value: s, label: s })),
            selected: source,
            onSelect: (v: string) => { setSource(v); setPage(1); },
          },
        ]
      : []),
    {
      key: 'date',
      title: 'Created date',
      options: DATE_PRESET_OPTIONS,
      selected: datePreset,
      onSelect: (v) => { setDatePreset(v as DatePreset); setPage(1); },
    },
  ];

  const Header = (
    <View style={{ gap: 12, marginBottom: 12 }}>
      {/* Web stat cards */}
      <View style={styles.statsRow}>
        {[
          { label: 'TOTAL', value: stats?.total ?? totalCount },
          { label: 'ASSIGNED', value: stats?.assigned ?? 0 },
          { label: 'FOLLOW-UPS', value: stats?.followUps ?? 0 },
          { label: 'OVERDUE', value: stats?.overdue ?? 0 },
        ].map((s) => (
          <View key={s.label} style={[styles.stat, { backgroundColor: t.cardBg, borderColor: t.border }]}>
            <Text style={[styles.statValue, { color: t.textPrimary }]}>{s.value}</Text>
            <Text style={[styles.statLabel, { color: t.textSecondary }]} numberOfLines={1}>{s.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.rowBetween}>
        <View style={[styles.rowCenter, { gap: 8, flex: 1 }]}>
          <Text style={[styles.sectionTitle, { color: t.textPrimary }]} numberOfLines={1}>
            {selectedAgent ? selectedAgent.name : 'Leads'}
          </Text>
          <View style={[styles.countChip, { backgroundColor: t.inputBg }]}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: t.textSecondary }}>{totalCount}</Text>
          </View>
          {isFetching && !isRefetching && <ActivityIndicator size="small" color={t.textMuted} />}
        </View>
        {activeFilterCount > 0 && (
          <TouchableOpacity onPress={resetFilters} hitSlop={8}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: t.textSecondary }}>Clear filters</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const Empty = isLoading ? (
    <View style={{ paddingVertical: 48, alignItems: 'center' }}>
      <ActivityIndicator size="large" color={t.brand} />
      <Text style={{ color: t.textSecondary, marginTop: 12, fontSize: 13 }}>Loading agent leads...</Text>
    </View>
  ) : isError ? (
    <View style={[styles.empty, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <ShieldAlert size={32} color={t.textMuted} />
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>Couldn't load leads</Text>
      <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center' }}>
        {(error as any)?.response?.data?.message || 'Something went wrong.'}
      </Text>
      <TouchableOpacity onPress={() => refetch()} style={[styles.primaryBtn, { backgroundColor: t.brand, marginTop: 6 }]}>
        <Text style={styles.primaryBtnText}>Retry</Text>
      </TouchableOpacity>
    </View>
  ) : (
    <View style={[styles.empty, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <Users size={32} color={t.textMuted} />
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>No leads found</Text>
      <Text style={{ fontSize: 12, color: t.textSecondary, textAlign: 'center' }}>Try a different search or filter.</Text>
    </View>
  );

  const Footer =
    totalPages > 1 ? (
      <View style={[styles.rowBetween, { marginTop: 14 }]}>
        <TouchableOpacity
          disabled={page <= 1 || isFetching}
          onPress={() => setPage((p) => Math.max(1, p - 1))}
          style={[styles.pageBtn, { borderColor: t.border, backgroundColor: t.cardBg, opacity: page <= 1 ? 0.45 : 1 }]}
        >
          <ChevronLeft size={16} color={t.textPrimary} />
        </TouchableOpacity>
        <Text style={{ fontSize: 12, fontWeight: '600', color: t.textSecondary }}>
          Page {page} of {totalPages}
        </Text>
        <TouchableOpacity
          disabled={page >= totalPages || isFetching}
          onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
          style={[styles.pageBtn, { borderColor: t.border, backgroundColor: t.cardBg, opacity: page >= totalPages ? 0.45 : 1 }]}
        >
          <ChevronRight size={16} color={t.textPrimary} />
        </TouchableOpacity>
      </View>
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      {/* Shared list header: back · title · filter · search */}
      <ScreenHeader
        title="Agent Lead Tracking"
        subtitle={d ? `${totalCount} ${totalCount === 1 ? 'lead' : 'leads'}` : 'Assigned leads and follow-ups'}
        actions={[
          { key: 'filter', icon: Filter, label: 'Filters', onPress: () => setFilterOpen(true), active: activeFilterCount > 0, badge: activeFilterCount || undefined },
        ]}
        search={{
          value: searchInput,
          onChangeText: setSearchInput,
          placeholder: 'Name, phone, email, source, location...',
        }}
      />

      <FilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        canReset={activeFilterCount > 0}
        onReset={() => { resetFilters(); setFilterOpen(false); }}
        sections={filterSections}
      />

      <FlatList
        data={isLoading || isError ? [] : leads}
        keyExtractor={(l) => String(l.leadId)}
        renderItem={({ item }) => (
          <LeadCard lead={item} t={t} canAssign={canAssign} onOpen={openLead} onReassign={openReassign} />
        )}
        ListHeaderComponent={isError ? null : Header}
        ListEmptyComponent={Empty}
        ListFooterComponent={Footer}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpacing + 20, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={[t.brand]} tintColor={t.brand} />}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={6}
        windowSize={7}
      />

      {/* Reassign sheet (web UpdateAssignment) */}
      <Modal visible={!!reassignLead} transparent animationType="slide" onRequestClose={() => setReassignLead(null)}>
        <View style={styles.overlay}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setReassignLead(null)} />
          <View style={[styles.sheet, { backgroundColor: t.cardBg }]}>
            <View style={[styles.handle, { backgroundColor: t.border }]} />
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: t.textPrimary }}>Reassign lead</Text>
                <Text style={{ fontSize: 12, color: t.textSecondary, marginTop: 2 }} numberOfLines={1}>
                  {reassignLead?.name}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setReassignLead(null)} style={[styles.closeBtn, { backgroundColor: t.inputBg }]} hitSlop={6}>
                <X size={17} color={t.textSecondary} />
              </TouchableOpacity>
            </View>

            {agents.length > 6 && (
              <View style={[styles.search, { backgroundColor: t.inputBg, borderColor: t.border, marginTop: 14 }]}>
                <Search size={15} color={t.textSecondary} />
                <TextInput
                  value={agentSearch}
                  onChangeText={setAgentSearch}
                  placeholder="Search team members..."
                  placeholderTextColor={t.textMuted}
                  style={{ flex: 1, color: t.textPrimary, fontSize: 14, paddingVertical: 0 }}
                />
              </View>
            )}

            <ScrollView style={{ maxHeight: 340, marginTop: 12 }} keyboardShouldPersistTaps="handled">
              {[{ userId: null as number | null, name: 'Unassigned', leadCount: -1 }, ...filteredAgents].map((a) => {
                const active = reassignTo === a.userId;
                return (
                  <TouchableOpacity
                    key={String(a.userId)}
                    onPress={() => setReassignTo(a.userId)}
                    style={[styles.agentRow, { borderColor: active ? t.textPrimary : t.border }]}
                  >
                    <View style={[styles.avatar, { width: 34, height: 34, borderRadius: 17, backgroundColor: t.inputBg }]}>
                      {a.userId == null ? (
                        <UserX size={15} color={t.textMuted} />
                      ) : (
                        <Text style={{ fontSize: 12, fontWeight: '800', color: t.textPrimary }}>{initials(a.name)}</Text>
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: '600', color: t.textPrimary }}>{a.name}</Text>
                      <Text style={{ fontSize: 11, color: t.textMuted, marginTop: 1 }}>
                        {a.leadCount < 0 ? 'Clear the assignment' : `${a.leadCount} leads`}
                      </Text>
                    </View>
                    <View style={[styles.radio, { borderColor: active ? t.textPrimary : t.textMuted }]}>
                      {active && <Check size={11} color={t.textPrimary} strokeWidth={3} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              onPress={confirmReassign}
              disabled={assignMutation.isPending || reassignTo === reassignLead?.assignedAgentId}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: t.brand,
                  marginTop: 14,
                  opacity: assignMutation.isPending || reassignTo === reassignLead?.assignedAgentId ? 0.55 : 1,
                },
              ]}
            >
              {assignMutation.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Save assignment</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  search: { height: 42, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },

  statsRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 2, borderRadius: 14, borderWidth: 1 },
  statValue: { fontSize: 17, fontWeight: '800' },
  statLabel: { fontSize: 9, fontWeight: '700', marginTop: 3, letterSpacing: 0.3 },

  sectionTitle: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  countChip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },

  card: { borderRadius: 16, borderWidth: 1, padding: 14 },
  leadName: { fontSize: 15, fontWeight: '700' },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, maxWidth: 150 },
  pillText: { fontSize: 11, fontWeight: '700' },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, rowGap: 8 },
  infoItem: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8 },
  infoText: { fontSize: 12, flexShrink: 1 },
  followUp: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1 },
  avatar: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  ghostBtn: { height: 34, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },

  empty: { borderRadius: 16, borderWidth: 1, padding: 28, alignItems: 'center', gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 4 },
  pageBtn: { width: 40, height: 36, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },

  overlay: { flex: 1, backgroundColor: 'rgba(2,6,23,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingTop: 10, paddingBottom: 28 },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 10 },
  closeBtn: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  agentRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, marginBottom: 8 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  primaryBtn: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
