import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Platform,
  Modal,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../theme/adminTheme';
import { Agent as AgentType } from '../../../admin/models/AgentTypes';
import { exportToExcel, exportToCSV } from '../../../Services/exportService';
import {
  Plus,
  Edit2,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Mail,
  Phone,
  MapPin,
  FileText,
  FileSpreadsheet,
  Users,
  Check,
  X,
  TrendingUp,
  Filter,
} from 'lucide-react-native';
import ScreenHeader from '../../../admin/components/ScreenHeader';
import FilterSheet from '../../../admin/components/FilterSheet';
import { DATE_PRESET_OPTIONS, DatePreset, presetToRange } from '../../../utils/dateRangePresets';

import { useAgents, useDeleteAgent, useApproveAgent, useRejectAgent } from '../../../admin/hooks/useAgents';
import Toast from 'react-native-toast-message';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { usePermissions } from '../../../authorization/hooks/usePermission';

export default function AgentListScreen() {
  const { canCreate, canEdit, canDelete } = usePermissions();
  const router = useRouter();
  const { isDark } = useTheme();
  const adminTheme = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState<'All' | 'Pending' | 'Approved' | 'Rejected'>('All');
  const [type, setType] = useState<'All' | 'Salary' | 'Hybrid' | 'Commission'>('All');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [filterOpen, setFilterOpen] = useState(false);

  // Pagination states
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);

  // Theme values
  const bgColor = adminTheme.primaryBg;
  const cardBg = adminTheme.cardBg;
  const textColor = adminTheme.textPrimary;
  const subTextColor = adminTheme.textSecondary;
  const borderCol = adminTheme.border;
  const inputBg = adminTheme.inputBg;
  const brandColor = adminTheme.brand;

  // Debounce search
  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);

    return () => clearTimeout(delayDebounce);
  }, [search]);

  // Query Params
  const queryParams = {
    page,
    pageSize,
    search: debouncedSearch.trim() || undefined,
    status: status !== 'All' ? status : undefined,
    type: type !== 'All' ? type : undefined,
    // Web Agent List From / To date (created on)
    fromDate: presetToRange(datePreset).from,
    toDate: presetToRange(datePreset).to,
  };

  const { data, isLoading, isRefetching, refetch, isStale } = useAgents(queryParams);
  const deleteAgentMutation = useDeleteAgent();
  const approveAgentMutation = useApproveAgent();
  const rejectAgentMutation = useRejectAgent();

  const agents: AgentType[] = Array.isArray(data?.data?.items)
    ? data.data.items
    : Array.isArray(data?.data)
    ? (data.data as any)
    : [];
  const totalCount = data?.data?.totalCount || agents.length || 0;
  const totalPages = data?.data?.totalPages || 1;
  const stats = data?.data?.stats;

  // Re-fetch when screen comes back into focus
  // Refetch on return only when the cached data is stale — create/edit/delete mutations
  // already invalidate this query, so a forced refetch on every focus was redundant.
  useFocusEffect(
    useCallback(() => {
      if (isStale) refetch();
    }, [isStale, refetch])
  );

  const handleApproveAgent = (agent: AgentType) => {
    Alert.alert(
      'Approve Agent?',
      `Are you sure you want to approve ${agent.fullName}? An active login account will be provisioned.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Approve',
          onPress: async () => {
            try {
              const res: any = await approveAgentMutation.mutateAsync(agent.agentId);
              // Web parity: approval provisions the login — show the credentials message from the server
              const msg = res?.message || `${agent.fullName} approved successfully`;
              if (res?.data?.password) {
                Alert.alert('Agent Approved', msg);
              } else {
                Toast.show({ type: 'success', text1: 'Approved', text2: msg });
              }
              refetch();
            } catch (err: any) {
              console.error('Failed to approve agent:', err);
              Toast.show({
                type: 'error',
                text1: 'Approval Failed',
                text2: err.response?.data?.message || err.message || 'Failed to approve agent',
              });
            }
          },
        },
      ]
    );
  };

  const handleRejectAgent = (agent: AgentType) => {
    Alert.alert(
      'Reject Agent?',
      `Are you sure you want to reject ${agent.fullName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Reject',
          style: 'destructive',
          onPress: async () => {
            try {
              const res: any = await rejectAgentMutation.mutateAsync(agent.agentId);
              Toast.show({
                type: 'success',
                text1: 'Rejected',
                text2: res?.message || 'Agent rejected successfully.',
              });
              refetch();
            } catch (err: any) {
              console.error('Failed to reject agent:', err);
              Toast.show({
                type: 'error',
                text1: 'Rejection Failed',
                text2: err.response?.data?.message || err.message || 'Failed to reject agent',
              });
            }
          },
        },
      ]
    );
  };

  const handleDeleteAgent = (agent: AgentType) => {
    Alert.alert(
      'Delete Agent',
      `Are you sure you want to delete ${agent.fullName}? This will remove the agent and all documents.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAgentMutation.mutateAsync(agent.agentId);
              Toast.show({
                type: 'success',
                text1: 'Success',
                text2: 'Agent deleted successfully',
              });
              refetch();
            } catch (err: any) {
              console.error('Failed to delete agent:', err);
              Toast.show({
                type: 'error',
                text1: 'Error',
                text2: err.response?.data?.message || err.message || 'Failed to delete agent',
              });
            }
          },
        },
      ]
    );
  };

  const handleExportCSV = async () => {
    await exportToCSV({
      data: agents,
      fileName: `Agents_Export_${new Date().toISOString().split('T')[0]}`,
      columns: [
        { header: 'Agent ID', key: 'agentId' },
        { header: 'Full Name', key: 'fullName' },
        { header: 'Email', key: 'email' },
        { header: 'Phone', key: 'phone' },
        { header: 'Address', key: 'address', formatter: (val) => val || 'N/A' },
        { header: 'Type', key: 'agentType' },
        { header: 'Salary', key: 'salary', formatter: (val) => val || 0 },
        { header: 'Commission Rules', key: 'commissionRules', formatter: (val) => val || 'N/A' },
        { header: 'Status', key: 'status' },
        { header: 'Created Date', key: 'createdOn', formatter: (val) => val ? val.split('T')[0] : 'N/A' },
      ],
    });
  };

  const handleExportExcel = async () => {
    await exportToExcel({
      data: agents,
      fileName: `Agents_Export_${new Date().toISOString().split('T')[0]}`,
      sheetName: 'Agents',
      columns: [
        { header: 'Agent ID', key: 'agentId' },
        { header: 'Full Name', key: 'fullName' },
        { header: 'Email', key: 'email' },
        { header: 'Phone', key: 'phone' },
        { header: 'Address', key: 'address', formatter: (val) => val || 'N/A' },
        { header: 'Type', key: 'agentType' },
        { header: 'Salary', key: 'salary', formatter: (val) => val || 0 },
        { header: 'Commission Rules', key: 'commissionRules', formatter: (val) => val || 'N/A' },
        { header: 'Status', key: 'status' },
        { header: 'Created Date', key: 'createdOn', formatter: (val) => val ? val.split('T')[0] : 'N/A' },
      ],
    });
  };

  const statusDot = (s: string) => {
    switch (s.toLowerCase()) {
      case 'approved':
        return '#10b981';
      case 'rejected':
        return '#ef4444';
      default:
        return '#f59e0b';
    }
  };

  const activeFilterCount = (status !== 'All' ? 1 : 0) + (type !== 'All' ? 1 : 0) + (datePreset !== 'all' ? 1 : 0);
  const resetFilters = () => {
    setStatus('All');
    setType('All');
    setDatePreset('all');
    setPage(1);
  };

  const ghostBtn = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 5,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: borderCol,
    backgroundColor: cardBg,
  };

  return (
    <View style={{ flex: 1, backgroundColor: bgColor }}>
      {/* Shared list header: back · title · + · filter · search · ⋮ */}
      <ScreenHeader
        title="Agent List"
        subtitle={data ? `${totalCount} ${totalCount === 1 ? 'agent' : 'agents'}` : 'Manage and approve agent onboarding'}
        actions={[
          ...(canCreate('Agent')
            ? [{ key: 'add', icon: Plus, label: 'Onboard agent', primary: true, onPress: () => router.push('/admin/teammanagement/CreateAgent') }]
            : []),
          { key: 'filter', icon: Filter, label: 'Filters', onPress: () => setFilterOpen(true), active: activeFilterCount > 0, badge: activeFilterCount || undefined },
        ]}
        search={{ value: search, onChangeText: setSearch, placeholder: 'Search name, email, phone...' }}
        menu={[
          { key: 'tracking', label: 'Agent Lead Tracking', icon: TrendingUp, onPress: () => router.push('/admin/teammanagement/AgentLeadTracking') },
          { key: 'excel', label: 'Export Excel (.xlsx)', icon: FileSpreadsheet, onPress: handleExportExcel },
          { key: 'csv', label: 'Export CSV (.csv)', icon: FileText, onPress: handleExportCSV },
        ]}
      />

      <FilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        canReset={activeFilterCount > 0}
        onReset={() => { resetFilters(); setFilterOpen(false); }}
        sections={[
          {
            key: 'status',
            title: 'Status',
            options: ['All', 'Pending', 'Approved', 'Rejected'].map((s) => ({ value: s, label: s })),
            selected: status,
            onSelect: (v) => { setStatus(v as typeof status); setPage(1); },
          },
          {
            key: 'type',
            title: 'Agent type',
            options: ['All', 'Salary', 'Commission', 'Hybrid'].map((s) => ({ value: s, label: s })),
            selected: type,
            onSelect: (v) => { setType(v as typeof type); setPage(1); },
          },
          {
            key: 'date',
            title: 'Created date',
            options: DATE_PRESET_OPTIONS,
            selected: datePreset,
            onSelect: (v) => { setDatePreset(v as DatePreset); setPage(1); },
          },
        ]}
      />

      {/* Agents List content */}
      {isLoading && !isRefetching ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={brandColor} />
          <Text style={{ color: subTextColor, marginTop: 12, fontSize: 12 }}>Loading agent records...</Text>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpacing, flexGrow: 1, gap: 12 }}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={[brandColor]} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Web "Agent List" banner stats: TOTAL / PENDING / APPROVED / REJECTED (follow the filters) */}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[
              { label: 'TOTAL', value: stats?.total ?? totalCount },
              { label: 'PENDING', value: stats?.pending ?? 0 },
              { label: 'APPROVED', value: stats?.approved ?? 0 },
              { label: 'REJECTED', value: stats?.rejected ?? 0 },
            ].map((st) => (
              <View
                key={st.label}
                style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: borderCol, backgroundColor: cardBg }}
              >
                <Text style={{ fontSize: 17, fontWeight: '800', color: textColor }}>{st.value}</Text>
                <Text style={{ fontSize: 9, fontWeight: '700', color: subTextColor, marginTop: 3, letterSpacing: 0.3 }}>{st.label}</Text>
              </View>
            ))}
          </View>

          {agents.length === 0 ? (
            <View style={{ backgroundColor: cardBg, borderRadius: 16, borderWidth: 1, borderColor: borderCol, padding: 32, alignItems: 'center', justifyContent: 'center' }}>
              <Users size={32} color={subTextColor} style={{ marginBottom: 12 }} />
              <Text style={{ color: textColor, fontWeight: '700', fontSize: 14 }}>No agents found</Text>
              <Text style={{ color: subTextColor, fontSize: 12, textAlign: 'center', marginTop: 4 }}>
                Try adjusting your search or filters.
              </Text>
            </View>
          ) : (
            agents.map((agent) => {
              const s = agent.status || 'Pending';
              const canApprove = canEdit('Agent') && (s.toLowerCase() === 'pending' || s.toLowerCase() === 'rejected');
              const canReject = canEdit('Agent') && s.toLowerCase() === 'pending';
              const hasActions = canApprove || canReject || canEdit('Agent') || canDelete('Agent');
              return (
                <View key={agent.agentId} style={{ backgroundColor: cardBg, borderRadius: 16, borderWidth: 1, borderColor: borderCol, padding: 14 }}>
                  <TouchableOpacity activeOpacity={0.8} onPress={() => router.push(`/admin/teammanagement/AgentDetails?id=${agent.agentId}`)}>
                    {/* Name · type · status */}
                    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                      <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: inputBg, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontSize: 15, fontWeight: '800', color: textColor }}>
                          {(agent.fullName || '?').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 15, fontWeight: '700', color: textColor }} numberOfLines={1}>{agent.fullName}</Text>
                        <Text style={{ fontSize: 12, color: subTextColor, marginTop: 2 }}>{agent.agentType || '—'} agent</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, backgroundColor: inputBg }}>
                        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statusDot(s) }} />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: textColor }}>{s}</Text>
                      </View>
                    </View>

                    {/* Contact */}
                    <View style={{ gap: 6, marginTop: 12 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Mail size={13} color={subTextColor} />
                        <Text style={{ fontSize: 12, color: subTextColor, flex: 1 }} numberOfLines={1}>{agent.email}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Phone size={13} color={subTextColor} />
                        <Text style={{ fontSize: 12, color: subTextColor }}>{agent.phone}</Text>
                      </View>
                      {!!agent.address && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <MapPin size={13} color={subTextColor} />
                          <Text style={{ fontSize: 12, color: subTextColor, flex: 1 }} numberOfLines={1}>{agent.address}</Text>
                        </View>
                      )}
                    </View>

                    {/* Compensation */}
                    <View style={{ flexDirection: 'row', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: borderCol }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 10, color: subTextColor, fontWeight: '700', letterSpacing: 0.3 }}>SALARY</Text>
                        <Text style={{ fontSize: 13, color: textColor, fontWeight: '700', marginTop: 2 }}>
                          {agent.salary ? `₹${agent.salary.toLocaleString('en-IN')}` : '₹0'}
                        </Text>
                      </View>
                      <View style={{ flex: 1, alignItems: 'flex-end' }}>
                        <Text style={{ fontSize: 10, color: subTextColor, fontWeight: '700', letterSpacing: 0.3 }}>COMMISSION</Text>
                        <Text style={{ fontSize: 13, color: textColor, fontWeight: '700', marginTop: 2 }} numberOfLines={1}>
                          {agent.commissionRules || 'None'}
                        </Text>
                      </View>
                    </View>

                    {agent.agentDocuments && agent.agentDocuments.length > 0 && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
                        <FileText size={13} color={subTextColor} />
                        <Text style={{ fontSize: 12, color: subTextColor }}>
                          {agent.agentDocuments.length} document{agent.agentDocuments.length === 1 ? '' : 's'} uploaded
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>

                  {/* Actions (web: Approve, Reject, Edit, Delete) — only Approve uses the brand colour */}
                  {hasActions && (
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: borderCol }}>
                      {canApprove && (
                        <TouchableOpacity onPress={() => handleApproveAgent(agent)} style={[ghostBtn, { backgroundColor: brandColor, borderColor: brandColor }]}>
                          <Check size={14} color="#ffffff" strokeWidth={2.5} />
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#ffffff' }}>Approve</Text>
                        </TouchableOpacity>
                      )}
                      {canReject && (
                        <TouchableOpacity onPress={() => handleRejectAgent(agent)} style={ghostBtn}>
                          <X size={14} color={textColor} />
                          <Text style={{ fontSize: 12, fontWeight: '600', color: textColor }}>Reject</Text>
                        </TouchableOpacity>
                      )}
                      {canEdit('Agent') && (
                        <TouchableOpacity onPress={() => router.push(`/admin/teammanagement/CreateAgent?id=${agent.agentId}`)} style={ghostBtn}>
                          <Edit2 size={13} color={textColor} />
                          <Text style={{ fontSize: 12, fontWeight: '600', color: textColor }}>Edit</Text>
                        </TouchableOpacity>
                      )}
                      {canDelete('Agent') && (
                        <TouchableOpacity onPress={() => handleDeleteAgent(agent)} style={ghostBtn} accessibilityLabel="Delete agent">
                          <Trash2 size={13} color="#ef4444" />
                          <Text style={{ fontSize: 12, fontWeight: '600', color: '#ef4444' }}>Delete</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                </View>
              );
            })
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
              <TouchableOpacity
                disabled={page <= 1}
                onPress={() => setPage((p) => Math.max(1, p - 1))}
                style={[ghostBtn, { opacity: page <= 1 ? 0.45 : 1 }]}
              >
                <ChevronLeft size={16} color={textColor} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: textColor }}>Prev</Text>
              </TouchableOpacity>
              <Text style={{ fontSize: 12, fontWeight: '600', color: subTextColor }}>
                Page {page} of {totalPages}
              </Text>
              <TouchableOpacity
                disabled={page >= totalPages}
                onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                style={[ghostBtn, { opacity: page >= totalPages ? 0.45 : 1 }]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: textColor }}>Next</Text>
                <ChevronRight size={16} color={textColor} />
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}
