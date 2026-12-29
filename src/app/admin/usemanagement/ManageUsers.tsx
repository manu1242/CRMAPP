import { useShallow } from 'zustand/react/shallow';
import { displayName, hasFullName } from '../../../utils/displayName';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Switch,
  Alert,
} from 'react-native';
import Toast, { BaseToast } from 'react-native-toast-message';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../theme/adminTheme';
import {
  Users,
  Search,
  Plus,
  ArrowLeft,
  Mail,
  Phone,
  Shield,
  Calendar as CalendarIcon,
  LogIn,
  X,
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Filter,
  CheckCircle,
  XCircle,
  Clock,
  Briefcase,
  UserCheck,
  UserX,
  FileText,
  Edit2,
  Trash2,
  Eye,
} from 'lucide-react-native';
import {
  userManagementService,
  UserItem,
  UserSummary,
  UserAttendanceCalendarResponse,
  CreateUserPayload,
} from '../../../admin/services/userManagementService';
import { useAuthStore } from '../../../auth/store/authStore';
import { useUserStore } from '../../../admin/store/useUserStore';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { usePermissions } from '../../../authorization/hooks/usePermission';
import { useDashboardTabStore } from '../../../admin/store/useDashboardTabStore';
import { resetNavigationLock } from '../../../navigation/safeNavigation';
import { queryClient } from '../../../api/queryClient';
import ScreenHeader from '../../../admin/components/ScreenHeader';
import FilterSheet from '../../../admin/components/FilterSheet';

const MONTHS_LIST = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export default function ManageUsers() {
  const router = useRouter();
  const { isDark } = useTheme();
  const adminTheme = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const { user, isAdmin, isSuperAdmin, isPartner, hasModuleAccess, can } = usePermissions();

  const canAccessUserMgmt = isAdmin || isSuperAdmin || isPartner || hasModuleAccess('User Management');
  // Web parity: every non-admin role (Partner included) needs the "Manage Users" permission from the web's
  // Role Management; Agent/Sales can never delete/deactivate (web DeleteUser is Admin/Partner/custom only).
  const { isAgent } = usePermissions();
  const canCreateUser = isAdmin || isSuperAdmin || can('Create', '/admin/usemanagement/ManageUsers');
  const canEditUser = isAdmin || isSuperAdmin || can('Edit', '/admin/usemanagement/ManageUsers');
  const canDeleteUser = isAdmin || isSuperAdmin || (!isAgent && can('Delete', '/admin/usemanagement/ManageUsers'));

  // Guard: Only visible to Admin, Partner, or other roles if Admin explicitly granted access
  useEffect(() => {
    if (!useAuthStore.getState().isAuthenticated) return; // logged out: AuthGuard handles routing
    if (!canAccessUserMgmt) {
      router.replace('/admin/dashboard');
    }
  }, [canAccessUserMgmt, router]);

  const bgColor = adminTheme.primaryBg;
  const cardBg = adminTheme.cardBg;
  const textColor = adminTheme.textPrimary;
  const subTextColor = adminTheme.textSecondary;
  const borderCol = adminTheme.border;

  // Subscribe to Zustand Store
  const {
    users,
    summary,
    availableRoles,
    isLoading: loading,
    isRefreshing: refreshing,
    error,
    search,
    selectedRole,
    selectedStatus,
    page,
    totalPages,
    fetchUsers,
    setSearch,
    setSelectedRole,
    setSelectedStatus,
    setPage,
  } = useUserStore(
    // Subscribe only to the fields used here (was: whole store → re-render on any change)
    useShallow((s) => ({ users: s.users, summary: s.summary, availableRoles: s.availableRoles, isLoading: s.isLoading, isRefreshing: s.isRefreshing, error: s.error, search: s.search, selectedRole: s.selectedRole, selectedStatus: s.selectedStatus, page: s.page, totalPages: s.totalPages, fetchUsers: s.fetchUsers, setSearch: s.setSearch, setSelectedRole: s.setSelectedRole, setSelectedStatus: s.setSelectedStatus, setPage: s.setPage }))
  );

  // Debounced search — the store refetches whenever `search` changes, which used to be every keystroke
  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    if (searchInput === search) return;
    const id = setTimeout(() => setSearch(searchInput), 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);


  // Impersonate Confirmation Popup Modal State
  const [impersonateTargetUser, setImpersonateTargetUser] = useState<UserItem | null>(null);
  const [impersonatingLoading, setImpersonatingLoading] = useState(false);

  // Deactivate Confirmation State
  const [deactivateTargetUser, setDeactivateTargetUser] = useState<UserItem | null>(null);

  // Activate / Retrieve Confirmation State
  const [activateTargetUser, setActivateTargetUser] = useState<UserItem | null>(null);

  // Suspend Confirmation State
  const [suspendTargetUser, setSuspendTargetUser] = useState<UserItem | null>(null);
  const [suspendReason, setSuspendReason] = useState<string>('');

  // Attendance Modal State
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [selectedUserForAttendance, setSelectedUserForAttendance] = useState<UserItem | null>(null);
  const [attendanceData, setAttendanceData] = useState<UserAttendanceCalendarResponse | null>(null);
  // Opens on the current month (was hard-coded to July 2026)
  const [attendanceMonthIndex, setAttendanceMonthIndex] = useState(() => new Date().getMonth());
  const [attendanceYear, setAttendanceYear] = useState(() => new Date().getFullYear());

  // Initial fetch and fetch on filter modification
  useEffect(() => {
    fetchUsers();
  }, [search, selectedRole, selectedStatus, page]);

  // Refetch when screen is focused (returning from Create/Edit User), skipping redundant initial mount
  const isFirstMountRef = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (isFirstMountRef.current) {
        isFirstMountRef.current = false;
        return;
      }
      fetchUsers();
    }, [fetchUsers])
  );



  // Confirm and Execute Impersonate
  const confirmImpersonate = async () => {
    if (!impersonateTargetUser) return;
    setImpersonatingLoading(true);
    try {
      const res = await userManagementService.impersonateUser(impersonateTargetUser.userId);
      if (res && res.success && res.data) {
        setImpersonateTargetUser(null);
        resetNavigationLock();
        queryClient.clear();
        await useAuthStore.getState().impersonate(res.data.token, res.data.user);
        // Route partner-role users to Partner Dashboard; agent/sales to sales tab; superadmin to superadmin dashboard
        const impersonatedRole = (res.data.user?.role ?? '').toLowerCase();
        if (impersonatedRole === 'partner') {
          router.replace('/admin/PartnerDashboard');
        } else if (impersonatedRole === 'agent' || impersonatedRole === 'sales') {
          useDashboardTabStore.getState().setActiveTab('sales');
          router.replace({ pathname: '/admin/dashboard', params: { tab: 'sales' } });
        } else if (impersonatedRole === 'superadmin') {
          router.replace('/superadmin/dashboard');
        } else {
          useDashboardTabStore.getState().setActiveTab('admin');
          router.replace('/admin/dashboard');
        }
      } else {
        Toast.show({
          type: 'error',
          text1: 'Impersonation Failed',
          text2: res.message || 'Failed to impersonate user',
        });
      }
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Error',
        text2: err.message || 'Impersonation request failed',
      });
    } finally {
      setImpersonatingLoading(false);
    }
  };

  // Web ManageUsers GetUserDetailsUrl: Agent → agent details, Partner → partner details, anyone else → employee details
  const openUserDetails = (u: UserItem) => {
    const role = (u.role || '').toLowerCase();
    if (role === 'agent' && u.agentDetailsId) router.push(`/admin/teammanagement/AgentDetails?id=${u.agentDetailsId}` as any);
    else if (role === 'partner' && u.partnerDetailsId) router.push(`/admin/teammanagement/channelpartner/PartnerDetails?id=${u.partnerDetailsId}` as any);
    else router.push(`/admin/teammanagement/EmployeeDetails?userId=${u.userId}` as any);
  };

  // Open Edit User Page
  const handleOpenEdit = (user: UserItem) => {
    router.push({
      pathname: '/admin/usemanagement/EditUser',
      params: {
        userId: String(user.userId),
        username: user.username || '',
        email: user.email || '',
        phone: user.phone || '',
        role: user.role || 'Agent',
        isActive: String(user.isActive),
      },
    });
  };

  // Handle User Deactivation (Delete API)
  const handleDeleteUser = (user: UserItem) => {
    setDeactivateTargetUser(user);
  };

  // Open Attendance Modal
  const handleOpenAttendance = async (user: UserItem) => {
    setSelectedUserForAttendance(user);
    setIsAttendanceModalOpen(true);
    fetchAttendanceCalendar(user.userId, MONTHS_LIST[attendanceMonthIndex], attendanceYear);
  };

  const fetchAttendanceCalendar = async (userId: number, month: string, year: number) => {
    setAttendanceLoading(true);
    try {
      const res = await userManagementService.getUserAttendanceCalendar(userId, { month, year });
      if (res && res.success) {
        setAttendanceData(res);
      }
    } catch (err: any) {
      console.error('Error fetching user attendance:', err);
      Toast.show({
        type: 'error',
        text1: 'Attendance Error',
        text2: err.message || 'Error fetching user attendance records',
      });
    } finally {
      setAttendanceLoading(false);
    }
  };

  // Navigate Attendance Month
  const handleMonthChange = (direction: 'prev' | 'next') => {
    if (!selectedUserForAttendance) return;
    let newIndex = attendanceMonthIndex;
    let newYear = attendanceYear;

    if (direction === 'prev') {
      if (attendanceMonthIndex === 0) {
        newIndex = 11;
        newYear -= 1;
      } else {
        newIndex -= 1;
      }
    } else {
      if (attendanceMonthIndex === 11) {
        newIndex = 0;
        newYear += 1;
      } else {
        newIndex += 1;
      }
    }

    setAttendanceMonthIndex(newIndex);
    setAttendanceYear(newYear);
    fetchAttendanceCalendar(selectedUserForAttendance.userId, MONTHS_LIST[newIndex], newYear);
  };

  const getRoleBadgeStyle = (role: string) => {
    switch (role?.toLowerCase()) {
      case 'admin':
        return { bg: '#10b98115', color: '#10b981', border: '#10b98140' };
      case 'agent':
        return { bg: '#3b82f615', color: '#3b82f6', border: '#3b82f640' };
      case 'partner':
        return { bg: '#f59e0b15', color: '#f59e0b', border: '#f59e0b40' };
      default:
        return { bg: '#64748b15', color: '#64748b', border: '#64748b40' };
    }
  };

  const getAttendanceStatusBadge = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'present':
        return { bg: '#10b98115', color: '#10b981', border: '#10b98140', icon: CheckCircle };
      case 'absent':
        return { bg: '#ef444415', color: '#ef4444', border: '#ef444440', icon: XCircle };
      case 'half day':
        return { bg: '#f59e0b15', color: '#f59e0b', border: '#f59e0b40', icon: Clock };
      case 'on leave':
      case 'leave':
        return { bg: '#8b5cf615', color: '#8b5cf6', border: '#8b5cf640', icon: CalendarIcon };
      default:
        return { bg: '#64748b15', color: '#64748b', border: '#64748b40', icon: Clock };
    }
  };

  const allRoleOptions = ['All', ...availableRoles];
  const allStatusOptions = ['All', 'Active', 'Inactive'];
  const [filterOpen, setFilterOpen] = useState(false);
  const activeFilterCount = (selectedRole !== 'All' ? 1 : 0) + (selectedStatus !== 'All' ? 1 : 0);
  const ghostBtn = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 5,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: borderCol,
  };

  return (
    <View style={{ flex: 1, backgroundColor: bgColor }}>
      {/* Shared list header: back · title · + · filter · search · ⋮ */}
      <ScreenHeader
        title="Manage Users"
        subtitle={summary ? `${summary.totalUsers} ${summary.totalUsers === 1 ? 'user' : 'users'}` : 'Team members and roles'}
        actions={[
          ...(canCreateUser ? [{ key: 'add', icon: Plus, label: 'Add user', primary: true, onPress: () => router.push('/admin/usemanagement/CreateUser') }] : []),
          { key: 'filter', icon: Filter, label: 'Filters', onPress: () => setFilterOpen(true), active: activeFilterCount > 0, badge: activeFilterCount || undefined },
        ]}
        search={{ value: searchInput, onChangeText: setSearchInput, placeholder: 'Search by name, email, phone...' }}
      />

      <FilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        canReset={activeFilterCount > 0}
        onReset={() => { setSelectedRole('All'); setSelectedStatus('All'); setFilterOpen(false); }}
        sections={[
          { key: 'role', title: 'Role', options: allRoleOptions.map((r) => ({ value: r, label: r })), selected: selectedRole, onSelect: setSelectedRole },
          { key: 'status', title: 'Status', options: allStatusOptions.map((s) => ({ value: s, label: s })), selected: selectedStatus, onSelect: setSelectedStatus },
        ]}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: Math.max(bottomSpacing, 120), flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchUsers(true)} colors={[adminTheme.brand]} tintColor={adminTheme.brand} />}
        keyboardShouldPersistTaps="handled"
      >
        {/* Web stats: Total Users · Active · Inactive */}
        {summary && (
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            {[
              { label: 'TOTAL', value: summary.totalUsers },
              { label: 'ACTIVE', value: summary.activeUsers },
              { label: 'INACTIVE', value: summary.inactiveUsers },
            ].map((s) => (
              <View key={s.label} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: borderCol, backgroundColor: cardBg }}>
                <Text style={{ fontSize: 17, fontWeight: '800', color: textColor }}>{s.value}</Text>
                <Text style={{ fontSize: 9, fontWeight: '700', color: subTextColor, marginTop: 3, letterSpacing: 0.3 }}>{s.label}</Text>
              </View>
            ))}
          </View>
        )}

        {activeFilterCount > 0 && (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 10 }}>
            <TouchableOpacity onPress={() => { setSelectedRole('All'); setSelectedStatus('All'); }} hitSlop={8}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: subTextColor }}>Clear filters</Text>
            </TouchableOpacity>
          </View>
        )}

        {loading ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={adminTheme.brand} />
            <Text style={{ marginTop: 12, color: subTextColor, fontSize: 13 }}>Loading users...</Text>
          </View>
        ) : error ? (
          <View style={{ padding: 24, backgroundColor: cardBg, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: borderCol, gap: 6 }}>
            <AlertCircle size={30} color={subTextColor} />
            <Text style={{ color: textColor, fontWeight: '700', fontSize: 14, textAlign: 'center' }}>{error}</Text>
            <TouchableOpacity onPress={() => fetchUsers()} style={{ marginTop: 8, backgroundColor: adminTheme.brand, paddingHorizontal: 18, height: 40, borderRadius: 12, justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : users.length === 0 ? (
          <View style={{ padding: 30, backgroundColor: cardBg, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: borderCol }}>
            <Users size={34} color={subTextColor} />
            <Text style={{ color: textColor, fontWeight: '700', marginTop: 10, fontSize: 15 }}>No users found</Text>
            <Text style={{ color: subTextColor, fontSize: 12, marginTop: 4 }}>Try a different search or filter.</Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {users.map((u) => (
              <View key={u.userId} style={{ backgroundColor: cardBg, borderRadius: 16, borderWidth: 1, borderColor: borderCol, padding: 14 }}>
                <TouchableOpacity activeOpacity={0.8} onPress={() => openUserDetails(u)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: adminTheme.inputBg, justifyContent: 'center', alignItems: 'center' }}>
                    <Text style={{ color: textColor, fontWeight: '800', fontSize: 15 }}>{(displayName(u.fullName, u.username) || 'U').charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: textColor }} numberOfLines={1}>{displayName(u.fullName, u.username)}</Text>
                    <Text style={{ fontSize: 12, color: subTextColor, marginTop: 2 }} numberOfLines={1}>
                      {hasFullName(u.fullName) ? `${u.username} · ` : ''}{u.role} · Joined {u.createdDate || '—'}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, backgroundColor: adminTheme.inputBg }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: u.isActive ? '#10b981' : adminTheme.textMuted }} />
                    <Text style={{ fontSize: 11, fontWeight: '700', color: textColor }}>{u.isActive ? 'Active' : 'Inactive'}</Text>
                  </View>
                </TouchableOpacity>

                <View style={{ gap: 6, marginTop: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Mail size={13} color={subTextColor} />
                    <Text style={{ fontSize: 12, color: subTextColor, flex: 1 }} numberOfLines={1}>{u.email}</Text>
                  </View>
                  {u.phone ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Phone size={13} color={subTextColor} />
                      <Text style={{ fontSize: 12, color: subTextColor }}>{u.phone}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Actions — neutral; only destructive labels use red */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: borderCol }}>
                  <TouchableOpacity onPress={() => openUserDetails(u)} style={ghostBtn} accessibilityLabel={`View ${u.username}`}>
                    <Eye size={13} color={textColor} />
                    <Text style={{ fontSize: 12, fontWeight: '600', color: textColor }}>View</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleOpenAttendance(u)} style={ghostBtn}>
                    <CalendarIcon size={13} color={textColor} />
                    <Text style={{ fontSize: 12, fontWeight: '600', color: textColor }}>Attendance</Text>
                  </TouchableOpacity>
                  {canEditUser && (
                    <TouchableOpacity onPress={() => handleOpenEdit(u)} style={ghostBtn}>
                      <Edit2 size={13} color={textColor} />
                      <Text style={{ fontSize: 12, fontWeight: '600', color: textColor }}>Edit</Text>
                    </TouchableOpacity>
                  )}
                  {canDeleteUser &&
                    (!u.isActive ? (
                      <TouchableOpacity onPress={() => setActivateTargetUser(u)} style={ghostBtn}>
                        <UserCheck size={13} color={textColor} />
                        <Text style={{ fontSize: 12, fontWeight: '600', color: textColor }}>Activate</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity onPress={() => { setSuspendReason(''); setSuspendTargetUser(u); }} style={ghostBtn}>
                        <UserX size={13} color={textColor} />
                        <Text style={{ fontSize: 12, fontWeight: '600', color: textColor }}>Suspend</Text>
                      </TouchableOpacity>
                    ))}
                  {canDeleteUser && u.isActive && (
                    <TouchableOpacity onPress={() => handleDeleteUser(u)} style={ghostBtn} accessibilityLabel={`Deactivate ${u.username}`}>
                      <Trash2 size={13} color="#ef4444" />
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#ef4444' }}>Deactivate</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))}
          </View>
        )}

        {totalPages > 1 && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
            <TouchableOpacity onPress={() => setPage(Math.max(1, page - 1))} disabled={page <= 1} style={[ghostBtn, { backgroundColor: cardBg, opacity: page <= 1 ? 0.45 : 1 }]}>
              <ChevronLeft size={16} color={textColor} />
              <Text style={{ fontSize: 12, fontWeight: '600', color: textColor }}>Prev</Text>
            </TouchableOpacity>
            <Text style={{ fontSize: 12, fontWeight: '600', color: subTextColor }}>Page {page} of {totalPages}</Text>
            <TouchableOpacity onPress={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages} style={[ghostBtn, { backgroundColor: cardBg, opacity: page >= totalPages ? 0.45 : 1 }]}>
              <Text style={{ fontSize: 12, fontWeight: '600', color: textColor }}>Next</Text>
              <ChevronRight size={16} color={textColor} />
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* CUSTOM GLOBAL POPUP MODAL FOR IMPERSONATION */}
      <Modal visible={!!impersonateTargetUser} transparent animationType="fade">
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.6)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 20,
          }}
        >
          <View
            style={{
              backgroundColor: cardBg,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: borderCol,
              padding: 24,
              width: '100%',
              maxWidth: 360,
              alignItems: 'center',
              gap: 12,
            }}
          >
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: '#8b5cf620',
                justifyContent: 'center',
                alignItems: 'center',
                borderWidth: 1,
                borderColor: '#8b5cf640',
              }}
            >
              <LogIn size={28} color="#8b5cf6" />
            </View>

            <Text style={{ fontSize: 18, fontWeight: '700', color: textColor, textAlign: 'center' }}>
              Confirm Impersonation
            </Text>

            <Text style={{ fontSize: 13, color: subTextColor, textAlign: 'center', lineHeight: 18 }}>
              Are you sure you want to log in as user{' '}
              <Text style={{ fontWeight: '700', color: textColor }}>
                {impersonateTargetUser?.username}
              </Text>{' '}
              ({impersonateTargetUser?.role})?
            </Text>

            <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: 8 }}>
              <TouchableOpacity
                onPress={() => setImpersonateTargetUser(null)}
                style={{
                  flex: 1,
                  height: 42,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: borderCol,
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: subTextColor, fontWeight: '600', fontSize: 13 }}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={confirmImpersonate}
                disabled={impersonatingLoading}
                style={{
                  flex: 1,
                  height: 42,
                  borderRadius: 10,
                  backgroundColor: '#8b5cf6',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                {impersonatingLoading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Impersonate</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ROLE and STATUS DROPDOWN MODALS removed (uses inline selectors now) */}

      {/* CREATE USER MODAL removed (uses standalone CreateUser screen) */}

      {/* POLISHED HIGH-END ATTENDANCE CALENDAR MODAL */}
      <Modal visible={isAttendanceModalOpen} animationType="slide" transparent>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 16 }}>
          <View
            style={{
              backgroundColor: cardBg,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: borderCol,
              padding: 20,
              maxHeight: '92%',
            }}
          >
            {/* Modal Top Navigation Bar */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 12,
                    backgroundColor: '#3b82f620',
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                >
                  <CalendarIcon size={20} color="#3b82f6" />
                </View>
                <View>
                  <Text style={{ fontSize: 17, fontWeight: '700', color: textColor }}>
                    Attendance Calendar
                  </Text>
                  <Text style={{ fontSize: 12, color: subTextColor }}>
                    Employee Monthly Activity & Time Logs
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => setIsAttendanceModalOpen(false)}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: bgColor,
                  justifyContent: 'center',
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: borderCol,
                }}
              >
                <X size={18} color={subTextColor} />
              </TouchableOpacity>
            </View>

            {/* Selected User Info Header Card */}
            {selectedUserForAttendance && (
              <View
                style={{
                  marginBottom: 16,
                  padding: 14,
                  backgroundColor: bgColor,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: borderCol,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 21,
                      backgroundColor: '#3b82f620',
                      justifyContent: 'center',
                      alignItems: 'center',
                      borderWidth: 1,
                      borderColor: '#3b82f640',
                    }}
                  >
                    <Text style={{ fontSize: 16, fontWeight: '700', color: '#3b82f6' }}>
                      {selectedUserForAttendance.username?.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: textColor }}>
                      {selectedUserForAttendance.username}
                    </Text>
                    <Text style={{ fontSize: 12, color: subTextColor }}>
                      {selectedUserForAttendance.email}
                    </Text>
                  </View>
                </View>

                {/* Role Chip */}
                <View
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 10,
                    backgroundColor: '#3b82f615',
                    borderWidth: 1,
                    borderColor: '#3b82f640',
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#3b82f6' }}>
                    {selectedUserForAttendance.role}
                  </Text>
                </View>
              </View>
            )}

            {/* Month & Year Navigation Control Bar */}
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingHorizontal: 12,
                paddingVertical: 10,
                backgroundColor: bgColor,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: borderCol,
                marginBottom: 16,
              }}
            >
              <TouchableOpacity
                onPress={() => handleMonthChange('prev')}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  backgroundColor: cardBg,
                  justifyContent: 'center',
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: borderCol,
                }}
              >
                <ChevronLeft size={18} color={textColor} />
              </TouchableOpacity>

              <View style={{ alignItems: 'center' }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: textColor }}>
                  {MONTHS_LIST[attendanceMonthIndex]} {attendanceYear}
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => handleMonthChange('next')}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  backgroundColor: cardBg,
                  justifyContent: 'center',
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: borderCol,
                }}
              >
                <ChevronRight size={18} color={textColor} />
              </TouchableOpacity>
            </View>

            {/* Attendance KPI Summary Cards */}
            {attendanceData?.summary && (
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
                <View
                  style={{
                    flex: 1,
                    padding: 10,
                    backgroundColor: cardBg,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: borderCol,
                    alignItems: 'center',
                  }}
                >
                  <Briefcase size={16} color="#3b82f6" style={{ marginBottom: 4 }} />
                  <Text style={{ fontSize: 10, color: subTextColor, fontWeight: '500' }}>
                    Working
                  </Text>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: textColor, marginTop: 2 }}>
                    {attendanceData.summary.workingDays}
                  </Text>
                </View>

                <View
                  style={{
                    flex: 1,
                    padding: 10,
                    backgroundColor: cardBg,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: borderCol,
                    alignItems: 'center',
                  }}
                >
                  <UserCheck size={16} color="#10b981" style={{ marginBottom: 4 }} />
                  <Text style={{ fontSize: 10, color: subTextColor, fontWeight: '500' }}>
                    Present
                  </Text>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: '#10b981', marginTop: 2 }}>
                    {attendanceData.summary.presentDays}
                  </Text>
                </View>

                <View
                  style={{
                    flex: 1,
                    padding: 10,
                    backgroundColor: cardBg,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: borderCol,
                    alignItems: 'center',
                  }}
                >
                  <UserX size={16} color="#ef4444" style={{ marginBottom: 4 }} />
                  <Text style={{ fontSize: 10, color: subTextColor, fontWeight: '500' }}>
                    Absent
                  </Text>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: '#ef4444', marginTop: 2 }}>
                    {attendanceData.summary.absentDays}
                  </Text>
                </View>

                <View
                  style={{
                    flex: 1,
                    padding: 10,
                    backgroundColor: cardBg,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: borderCol,
                    alignItems: 'center',
                  }}
                >
                  <Clock size={16} color="#f59e0b" style={{ marginBottom: 4 }} />
                  <Text style={{ fontSize: 10, color: subTextColor, fontWeight: '500' }}>
                    Pending
                  </Text>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: '#f59e0b', marginTop: 2 }}>
                    {attendanceData.summary.pendingRequests || 0}
                  </Text>
                </View>
              </View>
            )}

            {/* Daily Attendance Logs List */}
            {attendanceLoading ? (
              <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                <ActivityIndicator size="large" color="#3b82f6" />
                <Text style={{ marginTop: 10, fontSize: 13, color: subTextColor }}>
                  Loading attendance records...
                </Text>
              </View>
            ) : (
              <ScrollView contentContainerStyle={{ gap: 10 }} showsVerticalScrollIndicator={false}>
                {attendanceData?.attendance && attendanceData.attendance.length > 0 ? (
                  attendanceData.attendance.map((rec) => {
                    const statusBadge = getAttendanceStatusBadge(rec.status);
                    const StatusIcon = statusBadge.icon;
                    return (
                      <View
                        key={rec.attendanceId || rec.date}
                        style={{
                          padding: 12,
                          backgroundColor: cardBg,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: borderCol,
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <View style={{ gap: 4 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Text style={{ fontSize: 14, fontWeight: '700', color: textColor }}>
                              {rec.date}
                            </Text>
                            <Text style={{ fontSize: 12, color: subTextColor, fontWeight: '600' }}>
                              ({rec.dayOfWeek})
                            </Text>
                          </View>

                          {rec.loginTime ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 }}>
                              <Text style={{ fontSize: 11, color: subTextColor }}>
                                In: <Text style={{ fontWeight: '700', color: textColor }}>{rec.loginTime}</Text>
                              </Text>
                              <Text style={{ fontSize: 11, color: subTextColor }}>
                                Out: <Text style={{ fontWeight: '700', color: textColor }}>{rec.logoutTime || 'N/A'}</Text>
                              </Text>
                              {rec.workingHours > 0 ? (
                                <Text style={{ fontSize: 11, color: '#3b82f6', fontWeight: '600' }}>
                                  ({rec.workingHours} hrs)
                                </Text>
                              ) : null}
                            </View>
                          ) : (
                            <Text style={{ fontSize: 11, color: subTextColor, marginTop: 2 }}>
                              No login timestamps recorded
                            </Text>
                          )}
                        </View>

                        {/* Status Badge */}
                        <View
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 10,
                            backgroundColor: statusBadge.bg,
                            borderWidth: 1,
                            borderColor: statusBadge.border,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                          }}
                        >
                          <StatusIcon size={12} color={statusBadge.color} />
                          <Text style={{ fontSize: 11, fontWeight: '700', color: statusBadge.color }}>
                            {rec.status}
                          </Text>
                        </View>
                      </View>
                    );
                  })
                ) : (
                  <View style={{ paddingVertical: 30, alignItems: 'center' }}>
                    <CalendarIcon size={32} color={subTextColor} />
                    <Text style={{ fontSize: 14, fontWeight: '600', color: textColor, marginTop: 8 }}>
                      No Attendance Logs Found
                    </Text>
                    <Text style={{ fontSize: 12, color: subTextColor, marginTop: 2 }}>
                      No attendance records for {MONTHS_LIST[attendanceMonthIndex]} {attendanceYear}
                    </Text>
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Edit User Modal removed (uses standalone EditUser screen) */}

      {/* Sleek Toast-like Confirmation Overlay Card */}
      {deactivateTargetUser && (
        <View
          style={{
            position: 'absolute',
            bottom: 20,
            left: 20,
            right: 20,
            backgroundColor: cardBg,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: '#ef444450',
            padding: 16,
            flexDirection: 'column',
            gap: 12,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.15,
            shadowRadius: 12,
            elevation: 8,
            zIndex: 9999,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: '#ef444415',
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <Trash2 size={18} color="#ef4444" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: textColor }}>
                Deactivate User?
              </Text>
              <Text style={{ fontSize: 12, color: subTextColor, marginTop: 2 }}>
                Are you sure you want to deactivate {deactivateTargetUser.username}?
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <TouchableOpacity
              onPress={() => setDeactivateTargetUser(null)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: borderCol,
                backgroundColor: bgColor,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: subTextColor }}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={async () => {
                const target = deactivateTargetUser;
                setDeactivateTargetUser(null);
                try {
                  const res = await userManagementService.deleteUser(target.userId);
                  if (res && res.success) {
                    Toast.show({
                      type: 'success',
                      text1: 'Account Deactivated',
                      text2: res.message || 'User deactivated successfully',
                    });
                    fetchUsers();
                  } else {
                    Toast.show({
                      type: 'error',
                      text1: 'Deactivation Failed',
                      text2: res.message || 'Failed to deactivate account',
                    });
                  }
                } catch (err: any) {
                  console.error('Error deactivating user:', err);
                  Toast.show({
                    type: 'error',
                    text1: 'Error',
                    text2: err.message || 'Server error deactivating user',
                  });
                }
              }}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 8,
                backgroundColor: '#ef4444',
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#ffffff' }}>Deactivate</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ACTIVATE / RETRIEVE CONFIRMATION POPUP */}
      {activateTargetUser && (
        <View
          style={{
            position: 'absolute',
            bottom: 20,
            left: 20,
            right: 20,
            backgroundColor: cardBg,
            borderRadius: 14,
            padding: 16,
            borderWidth: 1,
            borderColor: '#10b98140',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.15,
            shadowRadius: 10,
            elevation: 8,
            gap: 12,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: '#10b98115',
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <UserCheck size={18} color="#10b981" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: textColor }}>
                Activate & Retrieve Account?
              </Text>
              <Text style={{ fontSize: 12, color: subTextColor, marginTop: 2 }}>
                Restore login access for {activateTargetUser.username}? Account will be reactivated in the directory.
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <TouchableOpacity
              onPress={() => setActivateTargetUser(null)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: borderCol,
                backgroundColor: bgColor,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: subTextColor }}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={async () => {
                const target = activateTargetUser;
                setActivateTargetUser(null);
                try {
                  const res = await userManagementService.activateUser(target.userId);
                  if (res && res.success) {
                    Toast.show({
                      type: 'success',
                      text1: 'Account Activated',
                      text2: res.message || 'User account activated and retrieved successfully',
                    });
                    fetchUsers();
                  } else {
                    Toast.show({
                      type: 'error',
                      text1: 'Activation Failed',
                      text2: res.message || 'Failed to activate account',
                    });
                  }
                } catch (err: any) {
                  console.error('Error activating user:', err);
                  Toast.show({
                    type: 'error',
                    text1: 'Error',
                    text2: err.message || 'Server error activating user',
                  });
                }
              }}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 8,
                backgroundColor: '#10b981',
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#ffffff' }}>Activate User</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* SUSPEND CONFIRMATION POPUP */}
      {suspendTargetUser && (
        <View
          style={{
            position: 'absolute',
            bottom: 20,
            left: 20,
            right: 20,
            backgroundColor: cardBg,
            borderRadius: 14,
            padding: 16,
            borderWidth: 1,
            borderColor: '#f59e0b40',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.15,
            shadowRadius: 10,
            elevation: 8,
            gap: 12,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: '#f59e0b15',
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <UserX size={18} color="#f59e0b" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: textColor }}>
                Suspend User Account?
              </Text>
              <Text style={{ fontSize: 12, color: subTextColor, marginTop: 2 }}>
                Temporarily block login access for {suspendTargetUser.username}.
              </Text>
            </View>
          </View>

          <TextInput
            placeholder="Reason (e.g. Payment pending or terms violation)"
            placeholderTextColor={subTextColor}
            value={suspendReason}
            onChangeText={setSuspendReason}
            style={{
              height: 38,
              borderWidth: 1,
              borderColor: borderCol,
              borderRadius: 8,
              paddingHorizontal: 10,
              fontSize: 12,
              color: textColor,
              backgroundColor: bgColor,
            }}
          />

          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <TouchableOpacity
              onPress={() => {
                setSuspendTargetUser(null);
                setSuspendReason('');
              }}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: borderCol,
                backgroundColor: bgColor,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: subTextColor }}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={async () => {
                const target = suspendTargetUser;
                const reason = suspendReason;
                setSuspendTargetUser(null);
                setSuspendReason('');
                try {
                  const res = await userManagementService.suspendUser(
                    target.userId,
                    reason.trim() ? { reason: reason.trim() } : undefined
                  );
                  if (res && res.success) {
                    Toast.show({
                      type: 'success',
                      text1: 'Account Suspended',
                      text2: res.message || 'User account suspended successfully',
                    });
                    fetchUsers();
                  } else {
                    Toast.show({
                      type: 'error',
                      text1: 'Suspension Failed',
                      text2: res.message || 'Failed to suspend account',
                    });
                  }
                } catch (err: any) {
                  console.error('Error suspending user:', err);
                  Toast.show({
                    type: 'error',
                    text1: 'Error',
                    text2: err.message || 'Server error suspending user',
                  });
                }
              }}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 8,
                backgroundColor: '#f59e0b',
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#ffffff' }}>Suspend User</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}
