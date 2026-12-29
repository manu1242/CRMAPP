import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Linking,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import {
  UserX,
  Search,
  CheckSquare,
  Square,
  UserPlus,
  Trash2,
  Phone,
  Mail,
  MapPin,
  X,
  ShieldAlert,

  Tag,
  MessageSquare,
  Users,
  UserCheck,
  CheckCheck,
  Inbox,
  Filter,
  Check,
  Trophy,
  RefreshCw,
} from 'lucide-react-native';
import ScreenHeader from '../../../admin/components/ScreenHeader';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme, AdminThemeTokens } from '../../../theme/adminTheme';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import {
  useUnassignedLeadsQuery,
  useUnassignedExecutivesQuery,
  useAssignUnassignedMutation,
  useDeleteUnassignedMutation,
} from '../../../admin/hooks/useUnassignedLeads';
import { UnassignedLeadItem, UnassignedSourceFilter } from '../../../admin/models/UnassignedLeadTypes';
import { usePermissions } from '../../../authorization/hooks/usePermission';
import { useAuthStore } from '../../../auth/store/authStore';
import { LeadActionsService, errorMessage } from '../../../admin/services/LeadActionsService';
import { ConfirmSheet, ResultSheet } from '../../../admin/components/LeadListSheets';

const FB_COLOR = '#4267B2';
const DANGER = '#ef4444';

const FbIcon = ({ size }: { size: number }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: FB_COLOR, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ color: '#fff', fontSize: size * 0.7, fontWeight: '800', lineHeight: size }}>f</Text>
  </View>
);

const SOURCE_FILTERS: { label: string; value: UnassignedSourceFilter }[] = [
  { label: 'All', value: '' },
  { label: 'Facebook', value: 'facebook' },
  { label: 'Website', value: 'website' },
  { label: 'Manual', value: 'manual' },
  { label: 'Other', value: 'other' },
];

const getErrorMessage = (err: any, fallback: string) =>
  err?.response?.data?.message || err?.message || fallback;

const formatDate = (iso?: string) => {
  if (!iso) return { date: '-', time: '' };
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { date: '-', time: '' };
  return {
    date: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
    time: d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }),
  };
};

/* ───────────────────────── Lead Card (memoized) ───────────────────────── */

type CardProps = {
  lead: UnassignedLeadItem;
  selected: boolean;
  t: AdminThemeTokens;
  onToggle: (id: number) => void;
  onOpen: (id: number) => void;
  onAssign: (id: number) => void;
  onDelete: (lead: UnassignedLeadItem) => void;
  /** Web parity: Assign needs the "Unassigned Leads" Edit permission, Delete the Delete permission */
  canAssign: boolean;
  canDelete: boolean;
};

const LeadCard = memo(function LeadCard({ lead, selected, t, onToggle, onOpen, onAssign, onDelete, canAssign, canDelete }: CardProps) {
  const { date, time } = formatDate(lead.createdDate);
  const isFb = !!lead.isFacebook;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: selected ? t.badgeBg : t.cardBg,
          borderColor: selected ? t.brand : t.border,
        },
      ]}
    >
      <View style={[styles.accentBar, { backgroundColor: isFb ? FB_COLOR : t.brand }]} />

      {/* Header */}
      <View style={styles.rowStart}>
        <TouchableOpacity onPress={() => onToggle(lead.leadId)} hitSlop={10} style={{ paddingTop: 2 }}>
          {selected ? <CheckSquare size={20} color={t.brand} /> : <Square size={20} color={t.textMuted} />}
        </TouchableOpacity>

        <TouchableOpacity style={{ flex: 1 }} activeOpacity={0.7} onPress={() => onOpen(lead.leadId)}>
          <Text style={[styles.name, { color: t.textPrimary }]} numberOfLines={1}>
            {lead.fullName || 'Unnamed Lead'}
          </Text>
          <View style={[styles.rowCenter, { gap: 6, marginTop: 4, flexWrap: 'wrap' }]}>
            {lead.source ? (
              <View
                style={[
                  styles.badge,
                  { backgroundColor: isFb ? `${FB_COLOR}1A` : t.inputBg, borderColor: isFb ? `${FB_COLOR}40` : t.border },
                ]}
              >
                {isFb ? <FbIcon size={12} /> : <Tag size={10} color={t.textSecondary} />}
                <Text style={[styles.badgeText, { color: isFb ? FB_COLOR : t.textSecondary }]}>{lead.source}</Text>
              </View>
            ) : null}
            {lead.handoverStatus === 'ReadyToBook' ? (
              <View style={[styles.badge, { backgroundColor: '#f59e0b1A', borderColor: '#f59e0b40' }]}>
                <Text style={[styles.badgeText, { color: '#f59e0b' }]}>Ready To Book</Text>
              </View>
            ) : null}
          </View>
        </TouchableOpacity>

        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[styles.date, { color: t.textSecondary }]}>{date}</Text>
          <Text style={[styles.time, { color: t.textMuted }]}>{time}</Text>
        </View>
      </View>

      {/* Contact */}
      <View style={[styles.rowCenter, { flexWrap: 'wrap', gap: 14, marginTop: 10, paddingLeft: 30 }]}>
        <TouchableOpacity
          disabled={!lead.phone}
          onPress={() => lead.phone && Linking.openURL(`tel:${lead.phone}`)}
          style={[styles.rowCenter, { gap: 5 }]}
        >
          <Phone size={12} color={t.brand} />
          <Text style={[styles.meta, { color: t.textPrimary }]}>{lead.phone || 'N/A'}</Text>
        </TouchableOpacity>
        {lead.email ? (
          <TouchableOpacity
            onPress={() => Linking.openURL(`mailto:${lead.email}`)}
            style={[styles.rowCenter, { gap: 5, flexShrink: 1 }]}
          >
            <Mail size={12} color={t.textSecondary} />
            <Text style={[styles.meta, { color: t.textPrimary, flexShrink: 1 }]} numberOfLines={1}>
              {lead.email}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Comments */}
      {lead.comments ? (
        <View style={[styles.rowStart, { gap: 6, marginTop: 8, paddingLeft: 30 }]}>
          <MessageSquare size={12} color={t.textMuted} style={{ marginTop: 2 }} />
          <Text style={[styles.comment, { color: t.textSecondary }]} numberOfLines={2}>
            {lead.comments}
          </Text>
        </View>
      ) : null}

      {/* Footer: BHK / Location / actions */}
      <View style={[styles.footer, { borderTopColor: t.border }]}>
        <View style={[styles.rowCenter, { gap: 18, flex: 1 }]}>
          <View>
            <Text style={[styles.label, { color: t.textMuted }]}>BHK</Text>
            <Text style={[styles.value, { color: t.textPrimary }]}>{lead.bhk || 'N/A'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: t.textMuted }]}>Location</Text>
            <View style={[styles.rowCenter, { gap: 3 }]}>
              <MapPin size={11} color={DANGER} />
              <Text style={[styles.value, { color: t.textPrimary, flex: 1 }]} numberOfLines={1}>
                {lead.preferredLocation || 'N/A'}
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.rowCenter, { gap: 8 }]}>
          {canDelete && (
          <TouchableOpacity
            onPress={() => onDelete(lead)}
            style={[styles.iconBtn, { backgroundColor: `${DANGER}15` }]}
            hitSlop={6}
          >
            <Trash2 size={14} color={DANGER} />
          </TouchableOpacity>
          )}
          {canAssign && (
          <TouchableOpacity
            onPress={() => onAssign(lead.leadId)}
            style={[styles.assignBtn, { backgroundColor: t.badgeBg }]}
          >
            <UserPlus size={12} color={t.brand} />
            <Text style={[styles.assignBtnText, { color: t.badgeText }]}>Assign</Text>
          </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
});

/* ───────────────────────── Screen ───────────────────────── */

export default function UnassignedLeadsScreen() {
  const { isDark } = useTheme();
  // Web parity: Agents/Sales only view; Admin, Partner and custom roles assign/delete with the
  // "Unassigned Leads" Edit/Delete permission from the web's Role Management.
  const { canEdit, canDelete, isAgent } = usePermissions();
  const canAssignLeads = !isAgent && canEdit('WebhookLeads');
  const canDeleteLeads = !isAgent && canDelete('WebhookLeads');
  const router = useRouter();
  const t = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [source, setSource] = useState<UnassignedSourceFilter>('');
  // Source filter: opened from the header filter icon as a bottom sheet
  const [filterOpen, setFilterOpen] = useState(false);
  const currentSourceLabel = SOURCE_FILTERS.find((f) => f.value === source)?.label ?? 'All';
  const openFilterMenu = () => setFilterOpen(true);

  useEffect(() => {
    const id = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(id);
  }, [searchInput]);

  // Selection
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());

  // Modals
  const [assignTargets, setAssignTargets] = useState<number[] | null>(null);
  const [execSearch, setExecSearch] = useState('');
  const [selectedExecId, setSelectedExecId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnassignedLeadItem | null>(null);

  // Data
  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useUnassignedLeadsQuery(search, source);

  const executivesQuery = useUnassignedExecutivesQuery(true);
  const executives = executivesQuery.data ?? [];

  const assignMutation = useAssignUnassignedMutation();
  const deleteMutation = useDeleteUnassignedMutation();

  // ── Web: "Assign by Location" / "Assign by Performance" and "Refresh Integrations" ──
  const queryClient = useQueryClient();
  const user = useAuthStore((st) => st.user);
  const metaQuery = useQuery({
    queryKey: ['leadPageMeta', user?.tenantId ?? 0, user?.userId ?? 0],
    queryFn: () => LeadActionsService.getMeta(),
    staleTime: 5 * 60 * 1000,
  });
  const canAutoAssign = !!metaQuery.data?.canAutoAssign && !isAgent;
  const canSync = !!metaQuery.data?.canSyncIntegrations;
  const [autoMode, setAutoMode] = useState<'location' | 'performance' | null>(null);
  const [autoRunning, setAutoRunning] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [autoResult, setAutoResult] = useState<{ title: string; message: string; groups: { heading: string; lines: string[]; tone?: 'ok' | 'warn' }[] } | null>(null);

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['unassignedLeads'] });
    queryClient.invalidateQueries({ queryKey: ['leads'] });
  };

  const runAutoAssign = async () => {
    if (!autoMode) return;
    setAutoRunning(true);
    try {
      const res = await LeadActionsService.autoAssign(autoMode);
      const byAgent = new Map<string, string[]>();
      (res.assignments || []).forEach((a) => {
        const list = byAgent.get(a.agentName || 'Executive') || [];
        list.push(a.leadName || 'Lead');
        byAgent.set(a.agentName || 'Executive', list);
      });
      setAutoMode(null);
      setAutoResult({
        title: autoMode === 'location' ? 'Assigned by location' : 'Assigned by performance',
        message: res.message,
        groups: [
          ...Array.from(byAgent.entries()).map(([agent, lines]) => ({ heading: agent, lines, tone: 'ok' as const })),
          { heading: 'Not assigned (no usable location)', lines: res.skippedLeads || [], tone: 'warn' as const },
          { heading: 'Executives without a profile location', lines: res.executivesWithoutLocationNames || [], tone: 'warn' as const },
        ],
      });
      setSelectedIds(new Set());
      refreshAll();
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Automatic assignment failed', text2: getErrorMessage(err, 'Please try again.') });
    } finally {
      setAutoRunning(false);
    }
  };

  const syncIntegrations = async () => {
    setSyncing(true);
    try {
      const res = await LeadActionsService.syncIntegrations();
      Toast.show({ type: 'success', text1: 'Integrations refreshed', text2: res?.message });
      refreshAll();
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Couldn’t refresh integrations', text2: errorMessage(err, 'Please try again.') });
    } finally {
      setSyncing(false);
    }
  };

  const leads = useMemo(() => data?.pages.flatMap((p) => p?.data?.items ?? []) ?? [], [data]);
  const firstPage = data?.pages[0]?.data;
  const stats = firstPage?.stats;
  const filteredTotal = firstPage?.totalCount ?? 0;

  // Drop selections that are no longer in the list (after assign/delete/filter)
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const visible = new Set(leads.map((l) => l.leadId));
      let changed = false;
      const next = new Set<number>();
      prev.forEach((id) => (visible.has(id) ? next.add(id) : (changed = true)));
      return changed ? next : prev;
    });
  }, [leads]);

  // Handlers (stable for memoized cards)
  const toggleSelect = useCallback((id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const openLead = useCallback((id: number) => router.push(`/admin/leads/${id}`), [router]);

  const openAssign = useCallback((id: number) => {
    setAssignTargets([id]);
    setExecSearch('');
    setSelectedExecId(null);
  }, []);

  const allSelected = leads.length > 0 && selectedIds.size === leads.length;
  const toggleSelectAll = () =>
    setSelectedIds(allSelected ? new Set() : new Set(leads.map((l) => l.leadId)));

  const openBulkAssign = () => {
    if (selectedIds.size === 0) return;
    setAssignTargets(Array.from(selectedIds));
    setExecSearch('');
    setSelectedExecId(null);
  };

  const filteredExecutives = useMemo(() => {
    const q = execSearch.trim().toLowerCase();
    if (!q) return executives;
    return executives.filter(
      (e) => e.username?.toLowerCase().includes(q) || e.role?.toLowerCase().includes(q)
    );
  }, [executives, execSearch]);

  const submitAssign = () => {
    if (!assignTargets?.length || !selectedExecId) {
      Toast.show({ type: 'error', text1: 'Select an executive', text2: 'Choose an executive to assign the lead(s).' });
      return;
    }
    assignMutation.mutate(
      { leadIds: assignTargets, executiveId: selectedExecId },
      {
        onSuccess: (res) => {
          if (res?.success) {
            Toast.show({ type: 'success', text1: 'Leads Assigned', text2: res.message });
            setAssignTargets(null);
          } else {
            Toast.show({ type: 'error', text1: 'Assignment Failed', text2: res?.message || 'Could not assign leads.' });
          }
        },
        onError: (err) =>
          Toast.show({ type: 'error', text1: 'Assignment Failed', text2: getErrorMessage(err, 'Could not assign leads.') }),
      }
    );
  };

  const submitDelete = () => {
    if (!deleteTarget) return;
    deleteMutation.mutate(deleteTarget.leadId, {
      onSuccess: (res) => {
        if (res?.success) {
          Toast.show({ type: 'success', text1: 'Lead Deleted', text2: res.message });
          setDeleteTarget(null);
        } else {
          Toast.show({ type: 'error', text1: 'Delete Failed', text2: res?.message || 'Failed to delete lead.' });
        }
      },
      onError: (err) =>
        Toast.show({ type: 'error', text1: 'Delete Failed', text2: getErrorMessage(err, 'Failed to delete lead.') }),
    });
  };

  const renderItem = useCallback(
    ({ item }: { item: UnassignedLeadItem }) => (
      <LeadCard
        canAssign={canAssignLeads}
        canDelete={canDeleteLeads}
        lead={item}
        selected={selectedIds.has(item.leadId)}
        t={t}
        onToggle={toggleSelect}
        onOpen={openLead}
        onAssign={openAssign}
        onDelete={setDeleteTarget}
      />
    ),
    [selectedIds, t, toggleSelect, openLead, openAssign, canAssignLeads, canDeleteLeads]
  );

  const statItems = [
    { label: 'Unassigned', value: stats?.totalUnassigned ?? 0, icon: <UserPlus size={14} color={t.brand} />, tint: t.badgeBg },
    { label: 'Facebook', value: stats?.facebookCount ?? 0, icon: <FbIcon size={16} />, tint: `${FB_COLOR}1A` },
    { label: 'Selected', value: selectedIds.size, icon: <CheckCheck size={14} color="#0ea5e9" />, tint: '#0ea5e91A' },
    { label: 'Executives', value: stats?.executivesCount ?? executives.length, icon: <Users size={14} color="#f59e0b" />, tint: '#f59e0b1A' },
  ];

  const ListHeader = (
    <View style={{ gap: 12, marginBottom: 4 }}>
      {/* Stats — single horizontal row */}
      <View style={styles.statsRow}>
        {statItems.map((s) => (
          <View key={s.label} style={[styles.statCard, { backgroundColor: t.cardBg, borderColor: t.border }]}>
            <View style={[styles.statIcon, { backgroundColor: s.tint }]}>{s.icon}</View>
            <Text style={[styles.statValue, { color: t.textPrimary }]} numberOfLines={1}>
              {s.value}
            </Text>
            <Text style={[styles.statLabel, { color: t.textSecondary }]} numberOfLines={1}>
              {s.label}
            </Text>
          </View>
        ))}
      </View>

      {/* Automatic assignment (web: Assign by Location / Assign by Performance) */}
      {(canAutoAssign && (stats?.totalUnassigned ?? 0) > 0) || canSync ? (
        <View style={[styles.autoCard, { backgroundColor: t.cardBg, borderColor: t.border }]}>
          <View style={[styles.rowBetween, { marginBottom: canAutoAssign && (stats?.totalUnassigned ?? 0) > 0 ? 10 : 0 }]}>
            <Text style={{ fontSize: 13.5, fontWeight: '700', color: t.textPrimary }}>
              {canAutoAssign && (stats?.totalUnassigned ?? 0) > 0 ? 'Auto-assign all unassigned leads' : 'New leads from integrations'}
            </Text>
            {canSync && (
              <TouchableOpacity
                onPress={syncIntegrations}
                disabled={syncing}
                style={[styles.rowCenter, { gap: 5 }]}
                accessibilityLabel="Refresh integrations"
              >
                {syncing ? <ActivityIndicator size="small" color={t.brand} /> : <RefreshCw size={14} color={t.brand} />}
                <Text style={{ fontSize: 12, fontWeight: '700', color: t.brand }}>{syncing ? 'Refreshing…' : 'Refresh'}</Text>
              </TouchableOpacity>
            )}
          </View>
          {canAutoAssign && (stats?.totalUnassigned ?? 0) > 0 && (
            <>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity onPress={() => setAutoMode('location')} style={[styles.autoBtn, { borderColor: t.brand }]}>
                  <MapPin size={15} color={t.brand} />
                  <Text style={[styles.autoBtnText, { color: t.brand }]}>By location</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setAutoMode('performance')} style={[styles.autoBtn, { borderColor: '#d97706' }]}>
                  <Trophy size={15} color="#d97706" />
                  <Text style={[styles.autoBtnText, { color: '#d97706' }]}>By performance</Text>
                </TouchableOpacity>
              </View>
              <Text style={{ fontSize: 11.5, color: t.textSecondary, marginTop: 8, lineHeight: 16 }}>
                Location gives each lead to the nearest agent (from agent profile locations). Performance follows the Team Dashboard booking ranking.
              </Text>
            </>
          )}
        </View>
      ) : null}

      {/* Select-all bar */}
      {leads.length > 0 && (
        <View style={[styles.rowBetween, { paddingHorizontal: 2 }]}>
          <TouchableOpacity onPress={toggleSelectAll} style={[styles.rowCenter, { gap: 8 }]}>
            {allSelected ? <CheckSquare size={18} color={t.brand} /> : <Square size={18} color={t.textMuted} />}
            <Text style={{ fontSize: 13, fontWeight: '600', color: t.textPrimary }}>Select All</Text>
          </TouchableOpacity>
          <Text style={{ fontSize: 12, color: t.textSecondary }}>
            Showing {leads.length} of {filteredTotal}
          </Text>
        </View>
      )}
    </View>
  );

  const ListEmpty = isLoading ? (
    <View style={styles.centerBox}>
      <ActivityIndicator size="large" color={t.brand} />
      <Text style={{ color: t.textSecondary, marginTop: 12, fontSize: 13 }}>Loading unassigned leads...</Text>
    </View>
  ) : isError ? (
    <View style={[styles.emptyCard, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      <ShieldAlert size={36} color={DANGER} />
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>Couldn't load leads</Text>
      <Text style={[styles.emptyText, { color: t.textSecondary }]}>{getErrorMessage(error, 'Something went wrong.')}</Text>
      <TouchableOpacity onPress={() => refetch()} style={[styles.primaryBtnSm, { backgroundColor: t.brand }]}>
        <Text style={styles.primaryBtnText}>Retry</Text>
      </TouchableOpacity>
    </View>
  ) : (
    <View style={[styles.emptyCard, { backgroundColor: t.cardBg, borderColor: t.border }]}>
      {search || source ? <UserX size={36} color={t.textMuted} /> : <Inbox size={36} color={t.textMuted} />}
      <Text style={[styles.emptyTitle, { color: t.textPrimary }]}>
        {search || source ? 'No matching leads' : 'No Unassigned Leads'}
      </Text>
      <Text style={[styles.emptyText, { color: t.textSecondary }]}>
        {search || source ? 'Try a different search or source filter.' : 'All leads have been assigned to sales executives.'}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.primaryBg }}>
      {/* Same header as Leads: back · title · filter · search */}
      <ScreenHeader
        title="Unassigned Leads"
        subtitle={`${filteredTotal} ${filteredTotal === 1 ? 'lead' : 'leads'}`}
        actions={[
          { key: 'filter', icon: Filter, label: 'Filter by source', onPress: openFilterMenu, active: !!source, badge: source ? 1 : undefined },
        ]}
        search={{ value: searchInput, onChangeText: setSearchInput, placeholder: 'Search any lead detail...' }}
      />
      {source ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8, flexDirection: 'row' }}>
          <TouchableOpacity
            onPress={() => setSource('')}
            style={[styles.rowCenter, { gap: 6, paddingHorizontal: 12, height: 32, borderRadius: 16, borderWidth: 1, borderColor: t.brand, backgroundColor: t.badgeBg }]}
            accessibilityLabel={`Remove ${currentSourceLabel} filter`}
          >
            <Filter size={12} color={t.brand} />
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: t.badgeText }}>{currentSourceLabel}</Text>
            <X size={12} color={t.brand} />
          </TouchableOpacity>
        </View>
      ) : null}

      <FlatList
        data={leads}
        keyExtractor={(item) => String(item.leadId)}
        renderItem={renderItem}
        extraData={selectedIds}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={ListEmpty}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: bottomSpacing + (selectedIds.size > 0 ? 72 : 0),
          flexGrow: 1,
        }}
        onEndReached={() => hasNextPage && !isFetchingNextPage && fetchNextPage()}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          isFetchingNextPage ? <ActivityIndicator style={{ marginVertical: 16 }} color={t.brand} /> : null
        }
        refreshControl={
          <RefreshControl
            refreshing={isRefetching && !isFetchingNextPage}
            onRefresh={refetch}
            colors={[t.brand]}
            tintColor={t.brand}
          />
        }
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews
      />

      {/* Floating selection bar */}
      {selectedIds.size > 0 && (
        <View
          style={[
            styles.selectionBar,
            { backgroundColor: t.cardBg, borderColor: t.border, bottom: bottomSpacing > 0 ? bottomSpacing - 8 : 16 },
          ]}
        >
          <TouchableOpacity onPress={() => setSelectedIds(new Set())} style={[styles.rowCenter, { gap: 6 }]}>
            <X size={16} color={t.textSecondary} />
            <Text style={{ color: t.textPrimary, fontWeight: '600', fontSize: 13 }}>{selectedIds.size} selected</Text>
          </TouchableOpacity>
          {canAssignLeads && (
          <TouchableOpacity onPress={openBulkAssign} style={[styles.primaryBtnSm, { backgroundColor: t.brand, marginTop: 0 }]}>
            <UserCheck size={14} color="#fff" />
            <Text style={styles.primaryBtnText}>Assign Selected</Text>
          </TouchableOpacity>
          )}
        </View>
      )}

      {/* Assign bottom sheet */}
      <Modal
        visible={!!assignTargets}
        transparent
        animationType="slide"
        onRequestClose={() => setAssignTargets(null)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setAssignTargets(null)} />
          <View style={[styles.sheet, { backgroundColor: t.cardBg }]}>
            <View style={[styles.sheetHandle, { backgroundColor: t.border }]} />
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: t.textPrimary }}>Assign to Executive</Text>
              <TouchableOpacity onPress={() => setAssignTargets(null)} hitSlop={8}>
                <X size={20} color={t.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 13, color: t.textSecondary, marginTop: 4 }}>
              {assignTargets?.length ?? 0} lead(s) will move to the executive's pipeline.
            </Text>

            <View style={[styles.searchBox, { backgroundColor: t.inputBg, borderColor: t.border, marginTop: 14 }]}>
              <Search size={15} color={t.textSecondary} />
              <TextInput
                style={{ flex: 1, color: t.textPrimary, fontSize: 14, paddingVertical: 0 }}
                placeholder="Search executives..."
                placeholderTextColor={t.textMuted}
                value={execSearch}
                onChangeText={setExecSearch}
              />
            </View>

            <ScrollView style={{ maxHeight: 320, marginTop: 10 }} keyboardShouldPersistTaps="handled">
              {executivesQuery.isLoading ? (
                <ActivityIndicator color={t.brand} style={{ marginVertical: 20 }} />
              ) : executivesQuery.isError ? (
                <View style={{ alignItems: 'center', padding: 12, gap: 8 }}>
                  <Text style={{ color: DANGER, fontSize: 13, textAlign: 'center' }}>
                    {getErrorMessage(executivesQuery.error, 'Could not load executives.')}
                  </Text>
                  <TouchableOpacity
                    onPress={() => executivesQuery.refetch()}
                    style={[styles.primaryBtnSm, { backgroundColor: t.brand, marginTop: 0 }]}
                  >
                    <Text style={styles.primaryBtnText}>Retry</Text>
                  </TouchableOpacity>
                </View>
              ) : filteredExecutives.length === 0 ? (
                <Text style={{ color: t.textSecondary, fontSize: 13, padding: 12, textAlign: 'center' }}>
                  No executives found
                </Text>
              ) : (
                filteredExecutives.map((e) => {
                  const active = selectedExecId === e.userId;
                  return (
                    <TouchableOpacity
                      key={e.userId}
                      onPress={() => setSelectedExecId(e.userId)}
                      style={[
                        styles.execRow,
                        { borderColor: active ? t.brand : t.border, backgroundColor: active ? t.badgeBg : 'transparent' },
                      ]}
                    >
                      <View style={[styles.avatar, { backgroundColor: t.badgeBg }]}>
                        <Text style={{ color: t.badgeText, fontWeight: '700' }}>
                          {(e.username || '?').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 14, fontWeight: '600', color: t.textPrimary }}>{e.username}</Text>
                        <Text style={{ fontSize: 11, color: t.textSecondary, marginTop: 1 }}>{e.role || 'Sales'}</Text>
                      </View>
                      <View style={[styles.radio, { borderColor: active ? t.brand : t.textMuted }]}>
                        {active && <View style={[styles.radioDot, { backgroundColor: t.brand }]} />}
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>

            <TouchableOpacity
              onPress={submitAssign}
              disabled={assignMutation.isPending || !selectedExecId}
              style={[
                styles.primaryBtn,
                { backgroundColor: t.brand, opacity: assignMutation.isPending || !selectedExecId ? 0.6 : 1 },
              ]}
            >
              {assignMutation.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryBtnText}>Confirm Assignment</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Source filter dropdown menu */}
      <Modal
        visible={filterOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setFilterOpen(false)}
      >
        <TouchableOpacity style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(2,6,23,0.5)' }} activeOpacity={1} onPress={() => setFilterOpen(false)}>
          <View style={{ backgroundColor: t.cardBg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 32, gap: 4 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: t.textPrimary, marginBottom: 8 }}>Source</Text>
            {SOURCE_FILTERS.map((f) => {
              const active = source === f.value;
              return (
                <TouchableOpacity
                  key={f.label}
                  onPress={() => {
                    setSource(f.value);
                    setFilterOpen(false);
                  }}
                  style={[styles.dropdownItem, active && { backgroundColor: t.badgeBg }]}
                >
                  {f.value === 'facebook' ? (
                    <FbIcon size={14} />
                  ) : (
                    <View style={[styles.dropdownDot, { backgroundColor: active ? t.brand : t.textMuted }]} />
                  )}
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 13,
                      fontWeight: active ? '700' : '500',
                      color: active ? t.badgeText : t.textPrimary,
                    }}
                  >
                    {f.label}
                  </Text>
                  {active && <Check size={14} color={t.brand} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>

      <ConfirmSheet
        visible={!!autoMode}
        title={autoMode === 'location' ? 'Assign by location?' : 'Assign by performance?'}
        message={`All ${stats?.totalUnassigned ?? ''} unassigned leads in your team will be assigned ${
          autoMode === 'location' ? 'to the nearest agent by location' : 'by Team Dashboard booking performance'
        }. You'll see who got which leads.`}
        confirmLabel="Assign now"
        busy={autoRunning}
        onClose={() => !autoRunning && setAutoMode(null)}
        onConfirm={runAutoAssign}
      />
      <ResultSheet
        visible={!!autoResult}
        title={autoResult?.title ?? ''}
        message={autoResult?.message ?? ''}
        groups={autoResult?.groups ?? []}
        onClose={() => setAutoResult(null)}
      />

      {/* Delete confirm */}
      <Modal visible={!!deleteTarget} transparent animationType="fade" onRequestClose={() => setDeleteTarget(null)}>
        <View style={styles.centerOverlay}>
          <View style={[styles.dialog, { backgroundColor: t.cardBg }]}>
            <View style={{ backgroundColor: `${DANGER}15`, padding: 12, borderRadius: 24 }}>
              <ShieldAlert size={30} color={DANGER} />
            </View>
            <Text style={{ fontSize: 17, fontWeight: '700', color: t.textPrimary, textAlign: 'center' }}>Delete Lead?</Text>
            <Text style={{ fontSize: 13, color: t.textSecondary, textAlign: 'center' }}>
              <Text style={{ fontWeight: '700', color: t.textPrimary }}>{deleteTarget?.fullName}</Text> will be permanently
              removed. This action cannot be undone.
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6, width: '100%' }}>
              <TouchableOpacity
                onPress={() => setDeleteTarget(null)}
                style={[styles.dialogBtn, { borderWidth: 1, borderColor: t.border }]}
              >
                <Text style={{ color: t.textPrimary, fontSize: 13, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={submitDelete}
                disabled={deleteMutation.isPending}
                style={[styles.dialogBtn, { backgroundColor: DANGER }]}
              >
                {deleteMutation.isPending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={{ color: '#fff', fontSize: 13, fontWeight: '700' }}>Delete</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  autoCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  autoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 10,
  },
  autoBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  rowStart: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },

  searchBox: {
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  statsRow: { flexDirection: 'row', gap: 8 },
  statCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1,
  },
  statIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  statValue: { fontSize: 16, fontWeight: '800' },
  statLabel: { fontSize: 10, fontWeight: '600', marginTop: 1 },

  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
  },
  dropdownDot: { width: 8, height: 8, borderRadius: 4, marginHorizontal: 3 },

  card: { borderRadius: 16, borderWidth: 1, padding: 14, paddingLeft: 16, overflow: 'hidden' },
  accentBar: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  name: { fontSize: 15, fontWeight: '700' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, borderWidth: 1 },
  badgeText: { fontSize: 10, fontWeight: '600' },
  date: { fontSize: 11, fontWeight: '600' },
  time: { fontSize: 10, marginTop: 1 },
  meta: { fontSize: 12 },
  comment: { fontSize: 12, fontStyle: 'italic', flex: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingTop: 10, borderTopWidth: 1, gap: 10 },
  label: { fontSize: 10, fontWeight: '600', marginBottom: 2 },
  value: { fontSize: 12, fontWeight: '600' },
  iconBtn: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  assignBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, height: 32, borderRadius: 10 },
  assignBtnText: { fontSize: 12, fontWeight: '700' },

  centerBox: { padding: 40, alignItems: 'center' },
  emptyCard: { borderRadius: 16, borderWidth: 1, padding: 28, alignItems: 'center', gap: 8, marginTop: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 4 },
  emptyText: { fontSize: 12, textAlign: 'center' },

  selectionBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },

  primaryBtn: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  primaryBtnSm: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 38, borderRadius: 12, marginTop: 8 },
  primaryBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  sheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 28 },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 14 },
  execRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 8 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 8, height: 8, borderRadius: 4 },

  centerOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  dialog: { borderRadius: 20, padding: 24, width: '100%', maxWidth: 340, alignItems: 'center', gap: 12 },
  dialogBtn: { flex: 1, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
});
