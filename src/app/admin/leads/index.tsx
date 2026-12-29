import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  Modal,
  Platform,
  Linking,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import Toast from 'react-native-toast-message';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  Filter,
  Plus,
  Check,
  X,
  RotateCcw,
  Calendar,
  Layers,
  Tag,
  ArrowUpDown,
  UserX,
  User,
  Users,
  Zap,
  CheckCircle2,
  MoreVertical,
  Trash2,
  FileSpreadsheet,
  Radio,
  Building2,
  BadgeCheck,
  Copy,
  MapPinCheck,
} from 'lucide-react-native';
import { useShallow } from 'zustand/react/shallow';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../theme/adminTheme';
import { usePermissions } from '../../../authorization/hooks/usePermission';
import { usePermissionStore } from '../../../authorization/store/permissionStore';
import { useAuthStore } from '../../../auth/store/authStore';
import { useLeadsQuery, useLeadFormOptionsQuery } from '../../../admin/hooks/useLeadsQuery';
import { LeadService } from '../../../admin/services/LeadService';
import ConnectionStateView from '../../components/ConnectionStateView';
import { LeadItem } from '../../../admin/models/LeadTypes';
import LeadCard from '../../../admin/components/LeadCard';
import ScreenHeader from '../../../admin/components/ScreenHeader';
import { LeadActionsService, errorMessage, HandoverAgent } from '../../../admin/services/LeadActionsService';
import {
  LeadActionsSheet,
  ExportSheet,
  CallOutcomeSheet,
  RegistrationSheet,
  HandoverAgentSheet,
  ConfirmSheet,
  ResultSheet,
  NotificationStagesSheet,
  ExportScope,
} from '../../../admin/components/LeadListSheets';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import InactivityDueBanner from '../../../admin/components/InactivityDueBanner';
import {
  useLeadFiltersStore,
  DEFAULT_LEAD_FILTERS,
  UNASSIGNED_FILTER,
  LeadFilters,
  LeadDatePreset,
  LeadSortOption,
  LeadQuickFilter,
  LeadOwnership,
} from '../../../admin/store/useLeadFiltersStore';
import { filtersMissingFromExport, quickFilterParams } from '../../../admin/utils/leadListParams';

// ─── Filter Options (same as the web Leads page) ─────────────────────────────
// Stages = default stages + the company's custom stages, Status = the web filter list; both come from
// GET /api/v1/leads/form-options (leadStages / filterStatuses). These fallbacks are the web defaults.

const FALLBACK_STAGES = [
  'Booked', 'Call Initiated', 'Call Not Picked', 'Contacted', 'Converted', 'Enquiry', 'Negotiation', 'New',
  'Office Meeting', 'Qualified', 'Quotation', 'Quotation Sent', 'Site Visit Done', 'Site Visit Requested', 'Support',
];
const FALLBACK_STATUSES = ['Active', 'Hot', 'Warm', 'Cold', 'Inactive', 'Enquiry', 'Callback', 'Support'];

// Web "Added" filter
const DATE_PRESET_OPTIONS: { id: LeadDatePreset; label: string }[] = [
  { id: 'all', label: 'Any time' },
  { id: 'today', label: 'Today' },
  { id: '15', label: 'Last 15 days' },
  { id: '30', label: 'Last 30 days' },
  { id: '45', label: 'Last 45 days' },
  { id: '90', label: 'Last 90 days' },
  { id: '3months', label: 'Last 3 months' },
  { id: '6months', label: 'Last 6 months' },
  { id: '12months', label: 'Last 12 months' },
];

// Web: the "Created" column sorts newest / oldest
const SORT_OPTIONS: { id: LeadSortOption; label: string; sortBy: string; sortDir: 'asc' | 'desc' }[] = [
  { id: 'newest', label: 'Newest first', sortBy: 'createdOn', sortDir: 'desc' },
  { id: 'oldest', label: 'Oldest first', sortBy: 'createdOn', sortDir: 'asc' },
];

const QUICK_LABELS: Record<Exclude<LeadQuickFilter, ''>, string> = {
  new: 'New leads',
  converted: 'Converted & Booked',
  sitevisits: 'Site visits done',
  duplicates: 'Duplicates',
};

// Web "Ownership" filter
const OWNERSHIP_LABELS: Record<Exclude<LeadOwnership, ''>, string> = {
  self: 'Assigned to me',
  other: 'Assigned to others',
  unassigned: 'Unassigned',
};

const FALLBACK_REGISTRATIONS = ['Pending / Under Review', 'Registered', 'Not Registered', 'Accompanying with customer', 'Not supported'];

type KpiId = 'all' | 'new' | 'unassigned' | 'converted' | 'sitevisits';

type ModalTab = 'date' | 'stage' | 'status' | 'registration' | 'source' | 'ownership' | 'agent' | 'sort';

/** Option values from form-options ([{ value, label }] or strings); fallback when missing. */
function optionValues(list: any, fallback: string[]): string[] {
  if (!Array.isArray(list) || list.length === 0) return fallback;
  const values = list
    .map((o: any) => (typeof o === 'string' ? o : o?.value ?? o?.Value ?? ''))
    .map((v: string) => String(v).trim())
    .filter(Boolean);
  return values.length ? values : fallback;
}

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
const formatYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Strict YYYY-MM-DD that is a real calendar date. */
function isValidYmd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

function getDateRange(preset: LeadDatePreset, customFrom?: string, customTo?: string): { from?: string; to?: string } {
  const now = new Date();
  if (preset === 'today') {
    const today = formatYMD(now);
    return { from: today, to: today };
  }
  if (/^\d+$/.test(preset)) {
    // Web: "Last N days" includes today
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (Number(preset) - 1));
    return { from: formatYMD(start), to: formatYMD(now) };
  }
  if (preset.endsWith('months')) {
    // Web: same day N months ago (clamped to that month's last day)
    const months = Number(preset.slice(0, -6));
    const first = new Date(now.getFullYear(), now.getMonth() - months, 1);
    const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const start = new Date(first.getFullYear(), first.getMonth(), Math.min(now.getDate(), lastDay));
    return { from: formatYMD(start), to: formatYMD(now) };
  }
  if (preset === 'custom') {
    const f = customFrom?.trim() || '';
    const t = customTo?.trim() || '';
    return { from: isValidYmd(f) ? f : undefined, to: isValidYmd(t) ? t : undefined };
  }
  return {};
}

function customDateLabel(from?: string, to?: string) {
  if (from && to) return from === to ? from : `${from} → ${to}`;
  if (from) return `From ${from}`;
  if (to) return `Until ${to}`;
  return 'Custom Date';
}

export default function LeadsScreen() {
  const router = useRouter();
  const { isDark } = useTheme();
  const adminTheme = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const { canCreate, canEdit } = usePermissions();

  // Applied filters / search / page live in a store, so they survive opening a lead and coming back
  const { filters, search, page, setFilters, setSearch, setPage, reset } = useLeadFiltersStore(
    useShallow((s) => ({
      filters: s.filters,
      search: s.search,
      page: s.page,
      setFilters: s.setFilters,
      setSearch: s.setSearch,
      setPage: s.setPage,
      reset: s.reset,
    }))
  );
  const { status, stage, datePreset, customFrom, customTo, assignee, source, projects, registrations, ownership, quick, sortOption } = filters;

  const [searchInput, setSearchInput] = useState(search);
  // Web searches as you type — wait until typing pauses, then search
  React.useEffect(() => {
    const term = searchInput.trim();
    if (term === search) return;
    const timer = setTimeout(() => setSearch(term), 450);
    return () => clearTimeout(timer);
  }, [searchInput, search, setSearch]);
  const [refreshing, setRefreshing] = useState(false);

  // Modal state — edits go to a draft and are applied on "Apply Filters"
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [activeModalTab, setActiveModalTab] = useState<ModalTab>('date');
  const [draft, setDraft] = useState<LeadFilters>(filters);
  const [agentSearch, setAgentSearch] = useState('');
  const patchDraft = (patch: Partial<LeadFilters>) => setDraft((d) => ({ ...d, ...patch }));

  // Agent filter — Agents only ever see their own leads, so they don't get it
  const user = useAuthStore((s) => s.user);
  const myPermissions = usePermissionStore((s) => s.myPermissions);
  const role = user?.role?.trim()?.toLowerCase() || '';
  const isAgentRole = myPermissions ? Boolean(myPermissions.isAgent) : role === 'agent' || role === 'sales';
  const showAgentFilter = !isAgentRole;

  // Same scoped list as the Assign modal (admin: all agents/employees, partner: own team)
  const agentsQuery = useQuery({
    queryKey: ['leadFilterAgents', user?.tenantId ?? 0, user?.userId ?? 0],
    queryFn: () => LeadService.getAssignableAgents(),
    enabled: showAgentFilter,
    staleTime: 10 * 60 * 1000,
  });
  const agents = useMemo(
    () =>
      (agentsQuery.data?.data || [])
        .filter((a) => a.userId > 0)
        .sort((a, b) => a.username.localeCompare(b.username)),
    [agentsQuery.data]
  );
  const filteredAgents = useMemo(() => {
    const q = agentSearch.trim().toLowerCase();
    return q ? agents.filter((a) => a.username.toLowerCase().includes(q) || (a.email || '').toLowerCase().includes(q)) : agents;
  }, [agents, agentSearch]);

  // Stage / Status options from the server (same lists as the web Leads page filters)
  const { data: formOptions } = useLeadFormOptionsQuery();
  const optionsData = (formOptions as any)?.data ?? {};
  const rawStages = optionsData.leadStages ?? optionsData.LeadStages;
  const rawStatuses = optionsData.filterStatuses ?? optionsData.FilterStatuses;
  const stageOptions = useMemo(() => ['All', ...optionValues(rawStages, FALLBACK_STAGES)], [rawStages]);
  const statusOptions = useMemo(() => ['All', ...optionValues(rawStatuses, FALLBACK_STATUSES)], [rawStatuses]);

  const selectedSort = SORT_OPTIONS.find((s) => s.id === sortOption) || SORT_OPTIONS[0];
  const { from, to } = useMemo(() => getDateRange(datePreset, customFrom, customTo), [datePreset, customFrom, customTo]);
  const hasDateFilter = datePreset !== 'all' && Boolean(from || to);

  const activeFilterCount =
    (status ? 1 : 0) +
    (stage ? 1 : 0) +
    (hasDateFilter ? 1 : 0) +
    (assignee ? 1 : 0) +
    (source ? 1 : 0) +
    (projects.length ? 1 : 0) +
    (registrations.length ? 1 : 0) +
    (ownership ? 1 : 0) +
    (quick ? 1 : 0) +
    (sortOption !== 'newest' ? 1 : 0);

  const queryParams = useMemo(
    () => ({
      page,
      pageSize: 10,
      search: search || undefined,
      status: status || undefined,
      stage: stage || undefined,
      from,
      to,
      // 0 = unassigned only, > 0 = that agent's leads
      executiveId: assignee ? assignee.id : undefined,
      source: source || undefined,
      projects: projects.length ? projects.join(',') : undefined,
      registrationFilters: registrations.length ? registrations : undefined,
      ownershipFilters: ownership ? [ownership] : undefined,
      ...quickFilterParams(quick),
      sortBy: selectedSort.sortBy,
      sortDir: selectedSort.sortDir,
    }),
    [page, search, status, stage, from, to, assignee, source, projects, registrations, ownership, quick, selectedSort]
  );

  const { data, isLoading, isFetching, error, refetch } = useLeadsQuery(queryParams);

  // ── Web Leads page actions (export, bulk upload, bulk delete, calls, registration, handover) ──
  const queryClient = useQueryClient();
  const refreshLeads = () => queryClient.invalidateQueries({ queryKey: ['leads'] });
  // Same permission flags the web page uses to show / hide each button
  const metaQuery = useQuery({
    queryKey: ['leadPageMeta', user?.tenantId ?? 0, user?.userId ?? 0],
    queryFn: () => LeadActionsService.getMeta(),
    staleTime: 5 * 60 * 1000,
  });
  const meta = metaQuery.data ?? null;
  const canExport = !!meta?.canExport;
  const canBulkUpload = !!meta?.canBulkUpload;
  const canBulkDelete = !!meta?.canDelete;
  const canSelect = canExport || canBulkDelete;
  const hasMoreActions = canSelect || canBulkUpload || !!meta?.canSyncIntegrations || !!meta?.isAdmin;

  // Selection mode (web: row checkboxes + "Export selected" / "Delete selected")
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Map<number, LeadItem>>(() => new Map());
  const toggleSelect = (lead: LeadItem) =>
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(lead.leadId)) next.delete(lead.leadId);
      else next.set(lead.leadId, lead);
      return next;
    });
  const startSelect = (lead?: LeadItem) => {
    if (!canSelect) return;
    setSelectMode(true);
    if (lead) setSelected(new Map([[lead.leadId, lead]]));
  };
  const exitSelect = () => {
    setSelectMode(false);
    setSelected(new Map());
  };

  const [actionsOpen, setActionsOpen] = useState(false);
  const [stagesOpen, setStagesOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [uploadFile, setUploadFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<{ title: string; message: string; groups: { heading: string; lines: string[]; tone?: 'ok' | 'warn' }[] } | null>(null);
  const [callLead, setCallLead] = useState<LeadItem | null>(null);
  const [savingCall, setSavingCall] = useState(false);
  const [registrationLead, setRegistrationLead] = useState<LeadItem | null>(null);
  const [savingRegistration, setSavingRegistration] = useState(false);
  const [readyLead, setReadyLead] = useState<LeadItem | null>(null);
  const [handingOver, setHandingOver] = useState(false);
  const [handoverLead, setHandoverLead] = useState<LeadItem | null>(null);
  const [assigningHandover, setAssigningHandover] = useState(false);
  const handoverAgentsQuery = useQuery({
    queryKey: ['leadHandoverAgents', user?.tenantId ?? 0],
    queryFn: () => LeadActionsService.getHandoverAgents(),
    enabled: !!handoverLead,
    staleTime: 10 * 60 * 1000,
  });

  const nameOf = (lead: LeadItem | null) => lead?.fullName || lead?.name || 'this lead';

  /** Web: the call link logs "Call initiated" in the lead history; the outcome is then saved from the drawer. */
  const handleCall = (lead: LeadItem) => {
    const phone = (lead.phone || '').replace(/[^0-9+]/g, '');
    if (!phone) return;
    if (meta?.canLogCalls) {
      LeadActionsService.recordCall(lead.leadId).catch(() => {});
      setCallLead(lead); // shown when the user comes back from the dialer
    }
    Linking.openURL(`tel:${phone}`);
  };

  const saveCallOutcome = async (outcome: string, details: string) => {
    if (!callLead) return;
    setSavingCall(true);
    try {
      const res = await LeadActionsService.saveCallOutcome(callLead.leadId, outcome, details);
      Toast.show({ type: 'success', text1: 'Call outcome saved', text2: res?.message });
      setCallLead(null);
      queryClient.invalidateQueries({ queryKey: ['leadDetails', callLead.leadId] });
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Couldn’t save the outcome', text2: errorMessage(err, 'Please try again.') });
    } finally {
      setSavingCall(false);
    }
  };

  const saveRegistration = async (status: string) => {
    if (!registrationLead) return;
    setSavingRegistration(true);
    try {
      const res = await LeadActionsService.updateRegistration(registrationLead.leadId, status);
      Toast.show({ type: 'success', text1: 'Registration updated', text2: res?.message || status });
      setRegistrationLead(null);
      refreshLeads();
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Couldn’t update registration', text2: errorMessage(err, 'Please try again.') });
    } finally {
      setSavingRegistration(false);
    }
  };

  const confirmReadyToBook = async () => {
    if (!readyLead) return;
    setHandingOver(true);
    try {
      const res = await LeadActionsService.markReadyToBook(readyLead.leadId);
      Toast.show({ type: 'success', text1: 'Handed over to Admin', text2: res?.message });
      setReadyLead(null);
      refreshLeads();
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Couldn’t hand over the lead', text2: errorMessage(err, 'Please try again.') });
    } finally {
      setHandingOver(false);
    }
  };

  const assignHandover = async (agent: HandoverAgent) => {
    if (!handoverLead) return;
    setAssigningHandover(true);
    try {
      const res = await LeadActionsService.assignToAgent(handoverLead.leadId, agent.userId);
      Toast.show({ type: 'success', text1: 'Lead assigned', text2: res?.message || agent.name });
      setHandoverLead(null);
      refreshLeads();
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Couldn’t assign the lead', text2: errorMessage(err, 'Please try again.') });
    } finally {
      setAssigningHandover(false);
    }
  };

  // Web export: the server builds the file for the current filters, or for the selected leads only
  const exportBlockedBy = filtersMissingFromExport({ quick, ownership, registrations });
  const runExport = async (format: 'excel' | 'csv', scope: ExportScope, includeSuppressedStages: boolean) => {
    setExporting(true);
    try {
      const { page: _page, pageSize: _size, ...filtersOnly } = queryParams;
      const ok = await LeadActionsService.exportLeads(
        filtersOnly,
        format,
        scope === 'selected' ? Array.from(selected.keys()) : [],
        scope === 'all' ? { includeSuppressedStages } : undefined
      );
      if (ok) setExportOpen(false);
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Export failed', text2: errorMessage(err, 'Please try again.') });
    } finally {
      setExporting(false);
    }
  };

  const confirmBulkDelete = async () => {
    setDeleting(true);
    try {
      const res = await LeadActionsService.bulkDelete(Array.from(selected.keys()));
      Toast.show({ type: 'success', text1: 'Leads deleted', text2: res?.message });
      setDeleteOpen(false);
      exitSelect();
      refreshLeads();
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Couldn’t delete the leads', text2: errorMessage(err, 'Please try again.') });
    } finally {
      setDeleting(false);
    }
  };

  const pickUploadFile = async () => {
    setActionsOpen(false);
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', '*/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (picked.canceled || !picked.assets?.[0]) return;
    const asset = picked.assets[0];
    if (!/\.xlsx$/i.test(asset.name || '')) {
      Toast.show({ type: 'error', text1: 'Choose an .xlsx file', text2: 'Bulk upload accepts Excel (.xlsx) files only. Use “Download sample file” for the format.' });
      return;
    }
    setUploadFile(asset);
  };

  const confirmUpload = async () => {
    if (!uploadFile) return;
    setUploading(true);
    try {
      const res: any = await LeadActionsService.bulkUpload({ uri: uploadFile.uri, name: uploadFile.name, mimeType: uploadFile.mimeType });
      const d = res?.data || {};
      setUploadFile(null);
      setResult({
        title: 'Bulk upload finished',
        message: res?.message || `${d.importedCount ?? 0} leads imported.`,
        groups: [{ heading: 'Skipped rows', lines: d.skippedRows || [], tone: 'warn' }],
      });
      refreshLeads();
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Upload failed', text2: errorMessage(err, 'Please check the file and try again.') });
    } finally {
      setUploading(false);
    }
  };

  const syncIntegrations = async () => {
    setSyncing(true);
    try {
      const res = await LeadActionsService.syncIntegrations();
      Toast.show({ type: 'success', text1: 'Integrations refreshed', text2: res?.message });
      setActionsOpen(false);
      refreshLeads();
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Couldn’t refresh integrations', text2: errorMessage(err, 'Please try again.') });
    } finally {
      setSyncing(false);
    }
  };

  // Web KPI cards — counts of all your leads (before filters). Tapping one filters the list, like the web.
  const stats = data?.data?.stats;
  const activeKpi: KpiId | null =
    assignee?.id === 0 ? 'unassigned' : quick === 'duplicates' ? null : quick ? quick : activeFilterCount === 0 && !search ? 'all' : null;
  const onKpiPress = (kpi: KpiId) => {
    if (kpi === 'all') {
      resetAllFilters();
    } else if (kpi === 'unassigned') {
      setFilters(activeKpi === 'unassigned' ? { assignee: null } : { assignee: UNASSIGNED_FILTER, quick: '' });
    } else {
      setFilters(
        activeKpi === kpi
          ? { quick: '' }
          : { quick: kpi, assignee: assignee?.id === 0 ? null : assignee }
      );
    }
  };

  const responseData = data?.data;
  // Web: the Source filter is offered only with the Leads ViewSource permission
  const canViewSource = Boolean(responseData?.canViewSource);
  const canViewOwnership = Boolean(responseData?.canViewLeadOwnership);
  const duplicateLeadCount = responseData?.duplicateLeadCount ?? 0;
  const registrationOptions = meta?.registrationStatuses?.length ? meta.registrationStatuses : FALLBACK_REGISTRATIONS;
  const sourceOptions = useMemo(() => ['All', ...(responseData?.sources ?? [])], [responseData?.sources]);

  // Web project / source filter triggers: tap a lead's project (or source) to add a filter pill; tap again or × to remove
  const toggleProject = (name: string) => {
    const key = name.trim().toLowerCase();
    if (!key) return;
    const exists = projects.some((p) => p.toLowerCase() === key);
    setFilters({ projects: exists ? projects.filter((p) => p.toLowerCase() !== key) : [...projects, name.trim()] });
  };
  const toggleSource = (value: string) => setFilters({ source: source.toLowerCase() === value.trim().toLowerCase() ? '' : value.trim() });
  const leads = responseData?.items || [];
  const totalCount = responseData?.totalCount || 0;
  const totalPages = Math.max(1, responseData?.totalPages || 1);
  const pageNumber = page;

  // If a filter shrinks the list below the current page, step back to the last page
  React.useEffect(() => {
    if (responseData && page > totalPages) setPage(totalPages);
  }, [responseData, page, totalPages, setPage]);

  // Search
  const handleSearchSubmit = () => setSearch(searchInput.trim());
  const handleClearSearch = () => {
    setSearchInput('');
    setSearch('');
  };

  // Modal
  const openFilterModal = () => {
    setDraft(filters);
    setAgentSearch('');
    setIsFilterModalOpen(true);
  };

  const applyModalFilters = () => {
    let next = draft;
    if (draft.datePreset === 'custom') {
      const f = draft.customFrom.trim();
      const t = draft.customTo.trim();
      if (!f && !t) {
        next = { ...draft, datePreset: 'all', customFrom: '', customTo: '' };
      } else if ((f && !isValidYmd(f)) || (t && !isValidYmd(t))) {
        setActiveModalTab('date');
        Toast.show({ type: 'error', text1: 'Invalid date', text2: 'Enter dates as YYYY-MM-DD, e.g. 2026-01-31.' });
        return;
      } else if (f && t && f > t) {
        setActiveModalTab('date');
        Toast.show({ type: 'error', text1: 'Invalid date range', text2: '“From” must be on or before “To”.' });
        return;
      } else {
        next = { ...draft, customFrom: f, customTo: t };
      }
    } else {
      next = { ...draft, customFrom: '', customTo: '' };
    }
    setFilters(next);
    setIsFilterModalOpen(false);
  };

  const resetAllFilters = () => {
    reset();
    setSearchInput('');
  };

  const resetDraftFilters = () => {
    setDraft(DEFAULT_LEAD_FILTERS);
    setAgentSearch('');
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refetch(), showAgentFilter ? agentsQuery.refetch() : Promise.resolve()]);
    setRefreshing(false);
  };

  // Theme colors
  const bgColor = adminTheme.primaryBg;
  const cardBg = adminTheme.cardBg;
  const textColor = adminTheme.textPrimary;
  const subTextColor = adminTheme.textSecondary;
  const borderCol = adminTheme.border;
  const inputBg = adminTheme.inputBg;
  const brandCol = adminTheme.brand;
  const activeBg = isDark ? '#064e3b' : '#ecfdf5';

  const renderOptionChips = (options: string[], selected: string, onSelect: (value: string) => void) => (
    <View style={styles.optionsWrap}>
      {options.map((opt) => {
        const isSelected = (opt === 'All' && !selected) || selected.toLowerCase() === opt.toLowerCase();
        return (
          <TouchableOpacity
            key={opt}
            onPress={() => onSelect(opt === 'All' ? '' : opt)}
            style={[styles.optionChip, { backgroundColor: isSelected ? activeBg : inputBg, borderColor: isSelected ? brandCol : borderCol }]}
          >
            <Text style={[styles.optionChipText, { color: isSelected ? brandCol : textColor, fontWeight: isSelected ? '700' : '500' }]}>{opt}</Text>
            {isSelected && <Check size={14} color={brandCol} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const modalTabs: { id: ModalTab; label: string; marked: boolean }[] = [
    { id: 'date', label: 'Added', marked: draft.datePreset !== 'all' },
    { id: 'stage', label: 'Stage', marked: !!draft.stage },
    { id: 'status', label: 'Status', marked: !!draft.status },
    { id: 'registration', label: 'Registration', marked: draft.registrations.length > 0 },
    ...(canViewOwnership ? [{ id: 'ownership' as ModalTab, label: 'Ownership', marked: !!draft.ownership }] : []),
    ...(canViewSource ? [{ id: 'source' as ModalTab, label: 'Source', marked: !!draft.source }] : []),
    ...(showAgentFilter ? [{ id: 'agent' as ModalTab, label: 'Agent', marked: !!draft.assignee }] : []),
    { id: 'sort', label: 'Sort', marked: draft.sortOption !== 'newest' },
  ];

  const renderAgentRow = (key: string, label: string, selected: boolean, onPress: () => void, icon: React.ReactNode, sub?: string) => (
    <TouchableOpacity
      key={key}
      onPress={onPress}
      style={[styles.sortOptionRow, { backgroundColor: selected ? activeBg : inputBg, borderColor: selected ? brandCol : borderCol }]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
        {icon}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[styles.optionChipText, { color: selected ? brandCol : textColor, fontWeight: selected ? '700' : '500' }]}>
            {label}
          </Text>
          {!!sub && (
            <Text numberOfLines={1} style={{ fontSize: 11, color: subTextColor, marginTop: 1 }}>
              {sub}
            </Text>
          )}
        </View>
      </View>
      {selected && <Check size={16} color={brandCol} />}
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: bgColor }]}>
      {/* Shared list header: back · Leads · + · filter · search · ⋮ */}
      <ScreenHeader
        title="Leads"
        subtitle={responseData ? `${totalCount.toLocaleString('en-IN')} ${totalCount === 1 ? 'lead' : 'leads'}` : undefined}
        actions={[
          ...(canCreate('Leads')
            ? [{ key: 'add', icon: Plus, label: 'Add lead', primary: true, onPress: () => router.push('/admin/leads/AddLead') }]
            : []),
          { key: 'filter', icon: Filter, label: 'Filters', onPress: openFilterModal, active: activeFilterCount > 0, badge: activeFilterCount || undefined },
        ]}
        search={{
          value: searchInput,
          onChangeText: setSearchInput,
          onSubmit: handleSearchSubmit,
          onClear: handleClearSearch,
          placeholder: 'Search all lead details',
        }}
        trailingActions={
          hasMoreActions
            ? [{ key: 'more', icon: MoreVertical, label: 'Lead actions: export, bulk upload, select', onPress: () => setActionsOpen(true) }]
            : []
        }
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: bottomSpacing + 20, flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={brandCol} colors={[brandCol]} />}
      >
        {/* Web lead-inactivity guard: leads that owe a reason */}
        <InactivityDueBanner />

        {/* ── KPI cards (web: Total / New / Unassigned / Converted — tap to filter) ── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={{ flexGrow: 0 }}
          contentContainerStyle={styles.kpiRow}
        >
          {(
            [
            { id: 'all', label: 'Total', value: stats?.total, icon: <Users size={14} color="#3b82f6" />, tint: '#3b82f6' },
            { id: 'new', label: 'New', value: stats?.new, icon: <Zap size={14} color="#06b6d4" />, tint: '#06b6d4' },
            ...(showAgentFilter
              ? [{ id: 'unassigned', label: 'Unassigned', value: stats?.unassigned, icon: <UserX size={14} color="#f59e0b" />, tint: '#f59e0b' }]
              : []),
            { id: 'converted', label: 'Converted & Booked', value: stats?.converted, icon: <CheckCircle2 size={14} color="#10b981" />, tint: '#10b981' },
            // Older servers don't count site visits: no card then
            ...(typeof stats?.completedSiteVisits === 'number'
              ? [{ id: 'sitevisits', label: 'Site visits done', value: stats.completedSiteVisits, icon: <MapPinCheck size={14} color="#8b5cf6" />, tint: '#8b5cf6' }]
              : []),
            ] as { id: KpiId; label: string; value?: number; icon: React.ReactNode; tint: string }[]
          ).map((kpi) => {
            const active = activeKpi === kpi.id;
            return (
              <TouchableOpacity
                key={kpi.id}
                onPress={() => onKpiPress(kpi.id)}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={`${kpi.label} leads: ${kpi.value ?? 0}`}
                style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: active ? kpi.tint : borderCol }, active && { borderWidth: 1.5 }]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={[styles.kpiValue, { color: textColor }]}>{typeof kpi.value === 'number' ? kpi.value : '–'}</Text>
                  {kpi.icon}
                </View>
                <Text style={[styles.kpiLabel, { color: active ? kpi.tint : subTextColor }]} numberOfLines={2}>
                  {kpi.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* ── Leads that share a phone number (web "Duplicates" quick filter) ── */}
        {duplicateLeadCount > 0 && quick !== 'duplicates' && (
          <TouchableOpacity
            onPress={() => setFilters({ quick: 'duplicates' })}
            accessibilityRole="button"
            style={[styles.duplicateBar, { backgroundColor: cardBg, borderColor: borderCol }]}
          >
            <Copy size={14} color="#d97706" />
            <Text style={{ flex: 1, fontSize: 12.5, color: textColor }}>
              <Text style={{ fontWeight: '700' }}>{duplicateLeadCount}</Text> leads share a phone number
            </Text>
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: brandCol }}>Show</Text>
          </TouchableOpacity>
        )}

        {/* ── Active filters (tap ✕ to remove one) ── */}
        {(activeFilterCount > 0 || !!search) && (
          <View style={styles.chipsSection}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll} keyboardShouldPersistTaps="handled">
              <TouchableOpacity
                onPress={resetAllFilters}
                style={[styles.chipPill, { backgroundColor: isDark ? '#7f1d1d33' : '#fef2f2', borderColor: '#ef4444' }]}
                activeOpacity={0.7}
              >
                <RotateCcw size={12} color="#ef4444" />
                <Text style={[styles.chipText, { color: '#ef4444', fontWeight: '700' }]}>Clear all</Text>
              </TouchableOpacity>

              {!!search && (
                <TouchableOpacity onPress={handleClearSearch} style={[styles.chipPill, { backgroundColor: activeBg, borderColor: brandCol }]}>
                  <Search size={12} color={brandCol} />
                  <Text style={[styles.chipText, { color: brandCol }]} numberOfLines={1}>“{search}”</Text>
                  <X size={12} color={brandCol} />
                </TouchableOpacity>
              )}

              {quick !== '' && (
                <TouchableOpacity onPress={() => setFilters({ quick: '' })} style={[styles.chipPill, { backgroundColor: activeBg, borderColor: brandCol }]}>
                  {quick === 'new' ? <Zap size={12} color={brandCol} /> : quick === 'duplicates' ? <Copy size={12} color={brandCol} /> : <CheckCircle2 size={12} color={brandCol} />}
                  <Text style={[styles.chipText, { color: brandCol, fontWeight: '700' }]}>{QUICK_LABELS[quick]}</Text>
                  <X size={12} color={brandCol} />
                </TouchableOpacity>
              )}

              {ownership !== '' && (
                <TouchableOpacity onPress={() => setFilters({ ownership: '' })} style={[styles.chipPill, { backgroundColor: activeBg, borderColor: brandCol }]}>
                  <User size={12} color={brandCol} />
                  <Text style={[styles.chipText, { color: brandCol }]}>{OWNERSHIP_LABELS[ownership]}</Text>
                  <X size={12} color={brandCol} />
                </TouchableOpacity>
              )}

              {registrations.map((registration) => (
                <TouchableOpacity
                  key={`registration-${registration}`}
                  onPress={() => setFilters({ registrations: registrations.filter((r) => r !== registration) })}
                  accessibilityLabel={`Remove ${registration} registration filter`}
                  style={[styles.chipPill, { backgroundColor: activeBg, borderColor: brandCol }]}
                >
                  <BadgeCheck size={12} color={brandCol} />
                  <Text style={[styles.chipText, { color: brandCol }]} numberOfLines={1}>{registration}</Text>
                  <X size={12} color={brandCol} />
                </TouchableOpacity>
              ))}

              {projects.map((project) => (
                <TouchableOpacity
                  key={`project-${project}`}
                  onPress={() => toggleProject(project)}
                  accessibilityLabel={`Remove ${project} project filter`}
                  style={[styles.chipPill, { backgroundColor: activeBg, borderColor: brandCol }]}
                >
                  <Building2 size={12} color={brandCol} />
                  <Text style={[styles.chipText, { color: brandCol, fontWeight: '700' }]} numberOfLines={1}>{project}</Text>
                  <X size={12} color={brandCol} />
                </TouchableOpacity>
              ))}

              {hasDateFilter && (
                <TouchableOpacity
                  onPress={() => setFilters({ datePreset: 'all', customFrom: '', customTo: '' })}
                  style={[styles.chipPill, { backgroundColor: activeBg, borderColor: brandCol }]}
                >
                  <Calendar size={12} color={brandCol} />
                  <Text style={[styles.chipText, { color: brandCol }]}>
                    {datePreset === 'custom' ? customDateLabel(from, to) : DATE_PRESET_OPTIONS.find((d) => d.id === datePreset)?.label}
                  </Text>
                  <X size={12} color={brandCol} />
                </TouchableOpacity>
              )}

              {assignee && (
                <TouchableOpacity
                  onPress={() => setFilters({ assignee: null })}
                  style={[
                    styles.chipPill,
                    assignee.id === 0
                      ? { backgroundColor: isDark ? '#78350f33' : '#fffbeb', borderColor: '#f59e0b' }
                      : { backgroundColor: activeBg, borderColor: brandCol },
                  ]}
                >
                  {assignee.id === 0 ? <UserX size={12} color="#f59e0b" /> : <User size={12} color={brandCol} />}
                  <Text style={[styles.chipText, { color: assignee.id === 0 ? '#f59e0b' : brandCol, fontWeight: '700' }]} numberOfLines={1}>
                    {assignee.id === 0 ? 'Unassigned only' : assignee.name}
                  </Text>
                  <X size={12} color={assignee.id === 0 ? '#f59e0b' : brandCol} />
                </TouchableOpacity>
              )}

              {stage !== '' && (
                <TouchableOpacity onPress={() => setFilters({ stage: '' })} style={[styles.chipPill, { backgroundColor: activeBg, borderColor: brandCol }]}>
                  <Layers size={12} color={brandCol} />
                  <Text style={[styles.chipText, { color: brandCol }]}>{stage}</Text>
                  <X size={12} color={brandCol} />
                </TouchableOpacity>
              )}

              {status !== '' && (
                <TouchableOpacity onPress={() => setFilters({ status: '' })} style={[styles.chipPill, { backgroundColor: activeBg, borderColor: brandCol }]}>
                  <Tag size={12} color={brandCol} />
                  <Text style={[styles.chipText, { color: brandCol }]}>{status}</Text>
                  <X size={12} color={brandCol} />
                </TouchableOpacity>
              )}

              {source !== '' && (
                <TouchableOpacity onPress={() => setFilters({ source: '' })} style={[styles.chipPill, { backgroundColor: activeBg, borderColor: brandCol }]}>
                  <Radio size={12} color={brandCol} />
                  <Text style={[styles.chipText, { color: brandCol }]} numberOfLines={1}>{source}</Text>
                  <X size={12} color={brandCol} />
                </TouchableOpacity>
              )}

              {sortOption !== 'newest' && (
                <TouchableOpacity
                  onPress={() => setFilters({ sortOption: 'newest' })}
                  style={[styles.chipPill, { backgroundColor: isDark ? '#1e1b4b' : '#eef2ff', borderColor: '#6366f1' }]}
                >
                  <ArrowUpDown size={12} color="#6366f1" />
                  <Text style={[styles.chipText, { color: '#6366f1' }]}>{selectedSort.label}</Text>
                  <X size={12} color="#6366f1" />
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>
        )}

        {/* ── Selection bar (web: "N selected · Export · Delete") ── */}
        {selectMode && (
          <View style={[styles.selectionBar, { backgroundColor: activeBg, borderColor: brandCol }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: textColor }}>{selected.size} selected</Text>
              <TouchableOpacity
                onPress={() =>
                  setSelected((prev) => {
                    const next = new Map(prev);
                    const allOnPage = leads.every((l: LeadItem) => next.has(l.leadId));
                    leads.forEach((l: LeadItem) => (allOnPage ? next.delete(l.leadId) : next.set(l.leadId, l)));
                    return next;
                  })
                }
              >
                <Text style={{ fontSize: 12, color: brandCol, fontWeight: '600', marginTop: 2 }}>
                  {leads.length > 0 && leads.every((l: LeadItem) => selected.has(l.leadId)) ? 'Unselect this page' : 'Select this page'}
                </Text>
              </TouchableOpacity>
            </View>
            {canExport && (
              <TouchableOpacity
                disabled={!selected.size}
                onPress={() => setExportOpen(true)}
                style={[styles.selectionBtn, { borderColor: '#16a34a', opacity: selected.size ? 1 : 0.5 }]}
              >
                <FileSpreadsheet size={14} color="#16a34a" />
                <Text style={[styles.selectionBtnText, { color: '#16a34a' }]}>Export</Text>
              </TouchableOpacity>
            )}
            {canBulkDelete && (
              <TouchableOpacity
                disabled={!selected.size}
                onPress={() => setDeleteOpen(true)}
                style={[styles.selectionBtn, { borderColor: '#dc2626', opacity: selected.size ? 1 : 0.5 }]}
              >
                <Trash2 size={14} color="#dc2626" />
                <Text style={[styles.selectionBtnText, { color: '#dc2626' }]}>Delete</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={exitSelect} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel="Stop selecting">
              <X size={18} color={subTextColor} />
            </TouchableOpacity>
          </View>
        )}

        {/* ── Summary ── */}
        <View style={styles.resultsSummaryBar}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[styles.summaryText, { color: subTextColor }]}>
              Showing <Text style={{ fontWeight: '700', color: textColor }}>{leads.length}</Text> of{' '}
              <Text style={{ fontWeight: '700', color: textColor }}>{totalCount}</Text> leads
            </Text>
            {isFetching && !isLoading && !refreshing && <ActivityIndicator size="small" color={brandCol} />}
          </View>
          {(activeFilterCount > 0 || !!search) && (
            <TouchableOpacity onPress={resetAllFilters}>
              <Text style={{ fontSize: 12, color: brandCol, fontWeight: '600' }}>Reset Filters</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ── List ── */}
        <ConnectionStateView isLoading={isLoading} error={error} hasData={leads.length > 0} onRetry={refetch} isRetrying={isLoading}>
          {isLoading && !refreshing ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={brandCol} />
              <Text style={[styles.loadingText, { color: subTextColor }]}>Fetching leads list...</Text>
            </View>
          ) : (
            <View style={styles.listContainer}>
              {leads.length > 0 ? (
                leads.map((lead: LeadItem) => (
                  <LeadCard
                    key={lead.leadId}
                    lead={lead}
                    canAssign={canEdit('Leads') && lead.canManageLead !== false}
                    canEditStage={canEdit('Leads') && lead.canManageLead !== false}
                    onAssignmentChange={() => refetch()}
                    onStageChange={() => refetch()}
                    meta={meta}
                    selectable={selectMode}
                    selected={selected.has(lead.leadId)}
                    onToggleSelect={toggleSelect}
                    onLongPress={canSelect && !selectMode ? startSelect : undefined}
                    onCall={handleCall}
                    onEditRegistration={setRegistrationLead}
                    onReadyToBook={setReadyLead}
                    onAssignHandover={setHandoverLead}
                    onProjectPress={toggleProject}
                    onSourcePress={canViewSource ? toggleSource : undefined}
                  />
                ))
              ) : (
                <View style={[styles.emptyContainer, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <Text style={[styles.emptyTitle, { color: textColor }]}>No Leads Found</Text>
                  <Text style={[styles.emptySub, { color: subTextColor }]}>
                    No leads match your current filter criteria. Try adjusting or resetting your filters.
                  </Text>
                  {(activeFilterCount > 0 || !!search) && (
                    <TouchableOpacity onPress={resetAllFilters} style={[styles.resetBtn, { backgroundColor: brandCol }]}>
                      <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '700' }}>Clear All Filters</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {totalPages > 1 && (
                <View style={[styles.paginationRow, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <TouchableOpacity
                    disabled={pageNumber <= 1}
                    onPress={() => setPage(pageNumber - 1)}
                    style={[styles.pageBtn, { backgroundColor: inputBg, opacity: pageNumber <= 1 ? 0.4 : 1 }]}
                  >
                    <ChevronLeft size={18} color={textColor} />
                    <Text style={[styles.pageBtnText, { color: textColor }]}>Prev</Text>
                  </TouchableOpacity>

                  <Text style={[styles.pageIndicator, { color: textColor }]}>
                    Page <Text style={{ fontWeight: '700' }}>{pageNumber}</Text> of {totalPages}
                  </Text>

                  <TouchableOpacity
                    disabled={pageNumber >= totalPages}
                    onPress={() => setPage(pageNumber + 1)}
                    style={[styles.pageBtn, { backgroundColor: inputBg, opacity: pageNumber >= totalPages ? 0.4 : 1 }]}
                  >
                    <Text style={[styles.pageBtnText, { color: textColor }]}>Next</Text>
                    <ChevronRight size={18} color={textColor} />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        </ConnectionStateView>
      </ScrollView>

      {/* ── Lead actions & their sheets ── */}
      <LeadActionsSheet
        visible={actionsOpen}
        onClose={() => setActionsOpen(false)}
        canExport={canExport}
        canBulkUpload={canBulkUpload}
        canSelect={canSelect}
        canSync={!!meta?.canSyncIntegrations}
        syncing={syncing}
        onSelect={() => {
          setActionsOpen(false);
          startSelect();
        }}
        onExport={() => {
          setActionsOpen(false);
          setExportOpen(true);
        }}
        onBulkUpload={pickUploadFile}
        onTemplate={() => {
          setActionsOpen(false);
          LeadActionsService.downloadTemplate();
        }}
        onSync={syncIntegrations}
        onNotificationStages={
          meta?.isAdmin
            ? () => {
                setActionsOpen(false);
                setStagesOpen(true);
              }
            : undefined
        }
      />
      <NotificationStagesSheet visible={stagesOpen} onClose={() => setStagesOpen(false)} />
      <ExportSheet
        visible={exportOpen}
        onClose={() => !exporting && setExportOpen(false)}
        selectedCount={selected.size}
        totalCount={totalCount}
        busy={exporting}
        onExport={runExport}
        canExportAll={canExport}
        unsupportedFilters={exportBlockedBy}
      />
      <ConfirmSheet
        visible={deleteOpen}
        title={`Delete ${selected.size} lead${selected.size === 1 ? '' : 's'}?`}
        message="This permanently deletes the selected leads. Leads that have quotations, bookings or invoices can’t be deleted."
        confirmLabel="Delete"
        danger
        busy={deleting}
        onClose={() => !deleting && setDeleteOpen(false)}
        onConfirm={confirmBulkDelete}
      />
      <ConfirmSheet
        visible={!!uploadFile}
        title="Upload leads?"
        message={`Import the leads in “${uploadFile?.name ?? ''}”. Rows with a contact or email that already exists are skipped.`}
        confirmLabel="Upload"
        busy={uploading}
        onClose={() => !uploading && setUploadFile(null)}
        onConfirm={confirmUpload}
      />
      <ResultSheet visible={!!result} title={result?.title ?? ''} message={result?.message ?? ''} groups={result?.groups ?? []} onClose={() => setResult(null)} />
      <CallOutcomeSheet
        visible={!!callLead}
        leadName={nameOf(callLead)}
        outcomes={meta?.callOutcomes ?? []}
        busy={savingCall}
        onClose={() => !savingCall && setCallLead(null)}
        onSave={saveCallOutcome}
      />
      <RegistrationSheet
        visible={!!registrationLead}
        leadName={nameOf(registrationLead)}
        current={registrationLead?.leadRegistrationStatus || 'Not Registered'}
        statuses={meta?.registrationStatuses ?? []}
        busy={savingRegistration}
        onClose={() => !savingRegistration && setRegistrationLead(null)}
        onSave={saveRegistration}
      />
      <ConfirmSheet
        visible={!!readyLead}
        title="Mark ready to book?"
        message={`${nameOf(readyLead)} will be handed over to Admin for booking. You will no longer be able to edit it.`}
        confirmLabel="Mark ready to book"
        busy={handingOver}
        onClose={() => !handingOver && setReadyLead(null)}
        onConfirm={confirmReadyToBook}
      />
      <HandoverAgentSheet
        visible={!!handoverLead}
        leadName={nameOf(handoverLead)}
        agents={handoverAgentsQuery.data ?? []}
        loading={handoverAgentsQuery.isLoading}
        busy={assigningHandover}
        onClose={() => !assigningHandover && setHandoverLead(null)}
        onAssign={assignHandover}
      />

      {/* ── Filter Modal ── */}
      <Modal visible={isFilterModalOpen} transparent animationType="slide" onRequestClose={() => setIsFilterModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalContent, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <View style={[styles.modalHeader, { borderBottomColor: borderCol }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Filter size={18} color={brandCol} />
                <Text style={[styles.modalTitle, { color: textColor }]}>Filter Leads</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                <TouchableOpacity onPress={resetDraftFilters}>
                  <Text style={{ fontSize: 13, color: '#ef4444', fontWeight: '600' }}>Reset</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setIsFilterModalOpen(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <X size={20} color={subTextColor} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Section tabs (scrolls sideways on small phones) */}
            <View style={[styles.modalTabsRow, { borderBottomColor: borderCol }]}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {modalTabs.map((tab) => (
                  <TouchableOpacity
                    key={tab.id}
                    onPress={() => setActiveModalTab(tab.id)}
                    style={[styles.modalTabItem, activeModalTab === tab.id && { borderBottomColor: brandCol, borderBottomWidth: 2 }]}
                  >
                    <Text style={[styles.modalTabLabel, { color: activeModalTab === tab.id ? brandCol : subTextColor }]}>
                      {tab.label}
                      {tab.marked ? ' •' : ''}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {activeModalTab === 'date' && (
                <View style={styles.tabSection}>
                  <Text style={[styles.sectionSubtitle, { color: subTextColor }]}>Lead added</Text>
                  <View style={styles.optionsWrap}>
                    {DATE_PRESET_OPTIONS.map((opt) => {
                      const isSelected = draft.datePreset === opt.id;
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          onPress={() => patchDraft({ datePreset: opt.id, customFrom: '', customTo: '' })}
                          style={[styles.optionChip, { backgroundColor: isSelected ? activeBg : inputBg, borderColor: isSelected ? brandCol : borderCol }]}
                        >
                          <Text style={[styles.optionChipText, { color: isSelected ? brandCol : textColor, fontWeight: isSelected ? '700' : '500' }]}>{opt.label}</Text>
                          {isSelected && <Check size={14} color={brandCol} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View style={{ marginTop: 16 }}>
                    <Text style={[styles.sectionSubtitle, { color: subTextColor }]}>Or Custom Range (YYYY-MM-DD)</Text>
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                      {(['customFrom', 'customTo'] as const).map((field) => {
                        const value = draft[field];
                        const invalid = draft.datePreset === 'custom' && !!value.trim() && !isValidYmd(value.trim());
                        return (
                          <View key={field} style={{ flex: 1 }}>
                            <Text style={{ fontSize: 11, color: subTextColor, marginBottom: 4 }}>{field === 'customFrom' ? 'From' : 'To'}</Text>
                            <TextInput
                              style={[styles.dateInput, { backgroundColor: inputBg, borderColor: invalid ? '#ef4444' : borderCol, color: textColor }]}
                              placeholder={field === 'customFrom' ? '2026-01-01' : '2026-12-31'}
                              placeholderTextColor={subTextColor}
                              keyboardType="numbers-and-punctuation"
                              maxLength={10}
                              value={value}
                              onChangeText={(v) => patchDraft({ [field]: v, datePreset: 'custom' } as Partial<LeadFilters>)}
                            />
                          </View>
                        );
                      })}
                    </View>
                  </View>
                </View>
              )}

              {activeModalTab === 'stage' && (
                <View style={styles.tabSection}>
                  <Text style={[styles.sectionSubtitle, { color: subTextColor }]}>Lead Stage</Text>
                  {renderOptionChips(stageOptions, draft.stage, (v) => patchDraft({ stage: v }))}
                </View>
              )}

              {activeModalTab === 'status' && (
                <View style={styles.tabSection}>
                  <Text style={[styles.sectionSubtitle, { color: subTextColor }]}>Lead Status</Text>
                  {renderOptionChips(statusOptions, draft.status, (v) => patchDraft({ status: v }))}
                </View>
              )}

              {activeModalTab === 'registration' && (
                <View style={styles.tabSection}>
                  <Text style={[styles.sectionSubtitle, { color: subTextColor }]}>Lead registration (choose one or more)</Text>
                  <View style={styles.optionsWrap}>
                    {registrationOptions.map((opt) => {
                      const isSelected = draft.registrations.includes(opt);
                      return (
                        <TouchableOpacity
                          key={opt}
                          onPress={() =>
                            patchDraft({
                              registrations: isSelected ? draft.registrations.filter((r) => r !== opt) : [...draft.registrations, opt],
                            })
                          }
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: isSelected }}
                          style={[styles.optionChip, { backgroundColor: isSelected ? activeBg : inputBg, borderColor: isSelected ? brandCol : borderCol }]}
                        >
                          <Text style={[styles.optionChipText, { color: isSelected ? brandCol : textColor, fontWeight: isSelected ? '700' : '500' }]}>{opt}</Text>
                          {isSelected && <Check size={14} color={brandCol} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {activeModalTab === 'ownership' && canViewOwnership && (
                <View style={styles.tabSection}>
                  <Text style={[styles.sectionSubtitle, { color: subTextColor }]}>Whose leads</Text>
                  {renderOptionChips(
                    ['All', ...Object.values(OWNERSHIP_LABELS)],
                    draft.ownership ? OWNERSHIP_LABELS[draft.ownership] : '',
                    (label) =>
                      patchDraft({
                        ownership: (Object.keys(OWNERSHIP_LABELS) as Exclude<LeadOwnership, ''>[]).find((key) => OWNERSHIP_LABELS[key] === label) ?? '',
                      })
                  )}
                </View>
              )}

              {activeModalTab === 'source' && canViewSource && (
                <View style={styles.tabSection}>
                  <Text style={[styles.sectionSubtitle, { color: subTextColor }]}>Lead Source</Text>
                  {sourceOptions.length > 1 ? (
                    renderOptionChips(sourceOptions, draft.source, (v) => patchDraft({ source: v }))
                  ) : (
                    <Text style={[styles.sectionSubtitle, { color: subTextColor }]}>No sources yet</Text>
                  )}
                </View>
              )}

              {activeModalTab === 'agent' && showAgentFilter && (
                <View style={styles.tabSection}>
                  <Text style={[styles.sectionSubtitle, { color: subTextColor }]}>Assigned Agent</Text>
                  {agents.length > 6 && (
                    <View style={[styles.searchBox, { backgroundColor: inputBg, borderColor: borderCol, flex: 0, marginBottom: 10 }]}>
                      <Search size={16} color={subTextColor} />
                      <TextInput
                        style={[styles.searchInput, { color: textColor }]}
                        placeholder="Search agent"
                        placeholderTextColor={subTextColor}
                        value={agentSearch}
                        onChangeText={setAgentSearch}
                      />
                      {agentSearch !== '' && (
                        <TouchableOpacity onPress={() => setAgentSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                          <X size={14} color={subTextColor} />
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                  <View style={{ gap: 8 }}>
                    {!agentSearch &&
                      renderAgentRow('all', 'All Agents', !draft.assignee, () => patchDraft({ assignee: null }), <User size={16} color={!draft.assignee ? brandCol : subTextColor} />)}
                    {!agentSearch &&
                      renderAgentRow(
                        'unassigned',
                        'Unassigned Leads Only',
                        draft.assignee?.id === 0,
                        () => patchDraft({ assignee: UNASSIGNED_FILTER }),
                        <UserX size={16} color={draft.assignee?.id === 0 ? brandCol : subTextColor} />
                      )}

                    {agentsQuery.isLoading ? (
                      <View style={{ paddingVertical: 16, alignItems: 'center' }}>
                        <ActivityIndicator size="small" color={brandCol} />
                      </View>
                    ) : agentsQuery.isError ? (
                      <TouchableOpacity onPress={() => agentsQuery.refetch()} style={{ paddingVertical: 12 }}>
                        <Text style={{ fontSize: 12.5, color: '#ef4444', textAlign: 'center' }}>Couldn’t load agents. Tap to retry.</Text>
                      </TouchableOpacity>
                    ) : filteredAgents.length === 0 ? (
                      <Text style={{ fontSize: 12.5, color: subTextColor, textAlign: 'center', paddingVertical: 12 }}>
                        {agentSearch ? 'No agent matches your search.' : 'No agents found.'}
                      </Text>
                    ) : (
                      filteredAgents.map((a) => {
                        const selected = draft.assignee?.id === a.userId;
                        return renderAgentRow(
                          String(a.userId),
                          a.username,
                          selected,
                          () => patchDraft({ assignee: { id: a.userId, name: a.username } }),
                          <User size={16} color={selected ? brandCol : subTextColor} />,
                          [a.role, typeof a.leadCount === 'number' ? `${a.leadCount} leads` : ''].filter(Boolean).join(' · ')
                        );
                      })
                    )}
                  </View>
                </View>
              )}

              {activeModalTab === 'sort' && (
                <View style={styles.tabSection}>
                  <Text style={[styles.sectionSubtitle, { color: subTextColor }]}>Sort Leads By</Text>
                  <View style={{ gap: 8, marginTop: 8 }}>
                    {SORT_OPTIONS.map((opt) => {
                      const isSelected = draft.sortOption === opt.id;
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          onPress={() => patchDraft({ sortOption: opt.id })}
                          style={[styles.sortOptionRow, { backgroundColor: isSelected ? activeBg : inputBg, borderColor: isSelected ? brandCol : borderCol }]}
                        >
                          <Text style={[styles.optionChipText, { color: isSelected ? brandCol : textColor, fontWeight: isSelected ? '700' : '500' }]}>{opt.label}</Text>
                          {isSelected && <Check size={16} color={brandCol} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: borderCol }]}>
              <TouchableOpacity onPress={() => setIsFilterModalOpen(false)} style={[styles.cancelBtn, { borderColor: borderCol }]}>
                <Text style={{ fontSize: 13, color: subTextColor, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={applyModalFilters} style={[styles.applyBtn, { backgroundColor: brandCol }]} activeOpacity={0.8}>
                <Text style={{ fontSize: 13, color: '#ffffff', fontWeight: '700' }}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
  },
  selectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  selectionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  selectionBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  kpiRow: {
    flexDirection: 'row',
    flexGrow: 1,
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 12,
  },
  duplicateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 10,
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  kpiCard: {
    flexGrow: 1,
    minWidth: 92,
    maxWidth: 170,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  kpiValue: {
    fontSize: 17,
    fontWeight: '800',
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  chipsSection: {
    marginTop: 10,
    paddingHorizontal: 16,
  },
  chipsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  chipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  resultsSummaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 4,
  },
  summaryText: {
    fontSize: 12,
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  emptyContainer: {
    padding: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    marginVertical: 20,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  resetBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 18,
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 14,
  },
  pageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  pageBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  pageIndicator: {
    fontSize: 13,
  },

  // Modal Styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    maxHeight: '80%',
    paddingBottom: Platform.OS === 'ios' ? 24 : 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalTabsRow: {
    paddingHorizontal: 12,
    borderBottomWidth: 1,
  },
  modalTabItem: {
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  modalTabLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  modalBody: {
    maxHeight: 360,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  tabSection: {
    paddingBottom: 16,
  },
  sectionSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  optionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  optionChipText: {
    fontSize: 13,
  },
  dateInput: {
    height: 42,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  sortOptionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  applyBtn: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 12,
  },
});
