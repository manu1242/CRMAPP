import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Alert,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { useRouter } from 'expo-router';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../theme/adminTheme';
import {
  Shield,
  ShieldCheck,
  Search,
  Plus,
  X,
  CheckCircle,
  AlertCircle,
  Settings,
  Save,
  ArrowLeft,
  ChevronRight,
  Trash2,
} from 'lucide-react-native';
import ScreenHeader from '../../../admin/components/ScreenHeader';
import {
  roleManagementService,
  RoleItem,
  RolePermissionsMatrixResponse,
} from '../../../admin/services/roleManagementService';
import { useRolePermissionsStore } from '../../../hooks/useRolePermissionsStore';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { usePermissions } from '../../../authorization/hooks/usePermission';

import { useAuthStore } from '../../../auth/store/authStore';
export default function RolesManagement() {
  const router = useRouter();
  const { isDark } = useTheme();
  const adminTheme = getAdminTheme(isDark);
  const { bottomSpacing } = useBottomNavSpacing();
  const { isAdmin, hasModuleAccess, can } = usePermissions();
  // Web Roles page: Add needs Create on Roles Management
  const canAddRole = isAdmin || can('Create', '/admin/usemanagement/RolesManagement');

  const canAccessUserMgmt = isAdmin || hasModuleAccess('User Management');

  // Guard: Only visible to Admin, or other roles if Admin explicitly granted access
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

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [search, setSearch] = useState('');
  // Debounced search (was a refetch on every keystroke)
  const [searchInput, setSearchInput] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(id);
  }, [searchInput]);



  // Add Role Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addLoading, setAddLoading] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newAllowedModules, setNewAllowedModules] = useState('');

  // Fetch Roles
  const fetchRoles = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const response = await roleManagementService.getRoles({
          search: search.trim() || undefined,
        });

        if (response && response.success !== false) {
          const rolesList = response.data || [];
          setRoles(rolesList);
          rolesList.forEach((r) => {
            useRolePermissionsStore.getState().fetchPermissionsForRole(r.roleName);
          });
        } else {
          setError('Failed to fetch role management data');
          Toast.show({
            type: 'error',
            text1: 'Fetch Error',
            text2: 'Failed to fetch role management data',
          });
        }
      } catch (err: any) {
        console.error('Error fetching roles:', err);
        setError(err.message || 'Error connecting to role service');
        Toast.show({
          type: 'error',
          text1: 'Connection Error',
          text2: err.message || 'Error connecting to role service',
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [search]
  );

  useEffect(() => {
    fetchRoles();
  }, [fetchRoles]);

  // Handle Add Role
  const handleAddRole = async () => {
    if (!newRoleName.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Validation Error',
        text2: 'Please enter a role name.',
      });
      return;
    }

    setAddLoading(true);
    try {
      const res = await roleManagementService.addRole({
        roleName: newRoleName.trim(),
        allowedModules: newAllowedModules.trim(),
      });

      if (res && res.success) {
        Toast.show({
          type: 'success',
          text1: 'Role Created',
          text2: res.message || 'Role created successfully!',
        });
        setIsAddModalOpen(false);
        setNewRoleName('');
        setNewAllowedModules('');
        fetchRoles();
      } else {
        Toast.show({
          type: 'error',
          text1: 'Creation Failed',
          text2: res.message || 'Failed to add role',
        });
      }
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Server Error',
        text2: err.message || 'Server error creating role',
      });
    } finally {
      setAddLoading(false);
    }
  };

  // Web DeleteRoles: Admin only; system roles can't be deleted (the API also blocks roles still in use)
  const SYSTEM_ROLES = ['admin', 'partner', 'agent', 'sales', 'superadmin'];
  const canDeleteRole = (r: RoleItem) => isAdmin && !SYSTEM_ROLES.includes((r.roleName || '').trim().toLowerCase());
  const confirmDelete = (r: RoleItem) =>
    Alert.alert('Delete role?', `Delete the "${r.roleName}" role? Roles assigned to users can't be deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await roleManagementService.deleteRole(r.id);
            Toast.show({ type: res?.success === false ? 'error' : 'success', text1: res?.message || 'Role deleted' });
            fetchRoles();
          } catch (err: any) {
            Toast.show({ type: 'error', text1: 'Delete failed', text2: err?.response?.data?.message || err.message });
          }
        },
      },
    ]);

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
      {/* Shared list header: back · title · + · search */}
      <ScreenHeader
        title="Roles Management"
        subtitle={loading ? 'Roles and permissions' : `${roles.length} ${roles.length === 1 ? 'role' : 'roles'}`}
        actions={canAddRole ? [{ key: 'add', icon: Plus, label: 'Add role', primary: true, onPress: () => setIsAddModalOpen(true) }] : []}
        search={{ value: searchInput, onChangeText: setSearchInput, placeholder: 'Search roles...' }}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpacing, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchRoles(true)} colors={[adminTheme.brand]} tintColor={adminTheme.brand} />}
      >
        {loading ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={adminTheme.brand} />
            <Text style={{ marginTop: 12, color: subTextColor, fontSize: 13 }}>Loading roles...</Text>
          </View>
        ) : error ? (
          <View style={{ padding: 24, backgroundColor: cardBg, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: borderCol, gap: 6 }}>
            <AlertCircle size={30} color={subTextColor} />
            <Text style={{ color: textColor, fontWeight: '700', fontSize: 14, textAlign: 'center' }}>{error}</Text>
            <TouchableOpacity onPress={() => fetchRoles()} style={{ marginTop: 8, backgroundColor: adminTheme.brand, paddingHorizontal: 18, height: 40, borderRadius: 12, justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : roles.length === 0 ? (
          <View style={{ padding: 30, backgroundColor: cardBg, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: borderCol }}>
            <Shield size={34} color={subTextColor} />
            <Text style={{ color: textColor, fontWeight: '700', marginTop: 10, fontSize: 15 }}>No roles found</Text>
            <Text style={{ color: subTextColor, fontSize: 12, marginTop: 4 }}>Create a role to manage user permissions.</Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {roles.map((r) => (
              <View key={r.id} style={{ backgroundColor: cardBg, borderRadius: 16, borderWidth: 1, borderColor: borderCol, padding: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: adminTheme.inputBg, alignItems: 'center', justifyContent: 'center' }}>
                    <Shield size={17} color={textColor} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: textColor }} numberOfLines={1}>{r.roleName}</Text>
                    <Text style={{ fontSize: 12, color: subTextColor, marginTop: 2 }}>
                      {SYSTEM_ROLES.includes((r.roleName || '').toLowerCase()) ? 'System role · ' : ''}
                      {r.accessType || 'Page-specific access'}
                    </Text>
                  </View>
                </View>

                {r.allowedModules ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                    {r.allowedModules.split(',').filter((m) => m.trim()).map((mod) => (
                      <View key={mod} style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: adminTheme.inputBg }}>
                        <Text style={{ fontSize: 11, color: textColor, fontWeight: '600' }}>{mod.trim()}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: borderCol }}>
                  <TouchableOpacity
                    onPress={() => router.push({ pathname: '/admin/usemanagement/RolePermissions', params: { roleName: r.roleName } })}
                    style={ghostBtn}
                  >
                    <Settings size={13} color={textColor} />
                    <Text style={{ fontSize: 12, fontWeight: '600', color: textColor }}>Permissions</Text>
                  </TouchableOpacity>
                  {canDeleteRole(r) && (
                    <TouchableOpacity onPress={() => confirmDelete(r)} style={ghostBtn} accessibilityLabel={`Delete ${r.roleName}`}>
                      <Trash2 size={13} color="#ef4444" />
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#ef4444' }}>Delete</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* ADD ROLE MODAL */}
      <Modal visible={isAddModalOpen} animationType="slide" transparent>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 }}>
          <View
            style={{
              backgroundColor: cardBg,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: borderCol,
              padding: 20,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: textColor }}>Add New Role</Text>
              <TouchableOpacity onPress={() => setIsAddModalOpen(false)}>
                <X size={20} color={subTextColor} />
              </TouchableOpacity>
            </View>

            <View style={{ gap: 12 }}>
              <View>
                <Text style={{ fontSize: 12, fontWeight: '600', color: subTextColor, marginBottom: 4 }}>
                  Role Name *
                </Text>
                <TextInput
                  style={{
                    height: 42,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: borderCol,
                    paddingHorizontal: 12,
                    color: textColor,
                    backgroundColor: bgColor,
                    fontSize: 13,
                  }}
                  placeholder="e.g. Sales Manager"
                  placeholderTextColor={subTextColor}
                  value={newRoleName}
                  onChangeText={setNewRoleName}
                />
              </View>

              <View>
                <Text style={{ fontSize: 12, fontWeight: '600', color: subTextColor, marginBottom: 4 }}>
                  Allowed Modules (comma-separated)
                </Text>
                <TextInput
                  style={{
                    height: 42,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: borderCol,
                    paddingHorizontal: 12,
                    color: textColor,
                    backgroundColor: bgColor,
                    fontSize: 13,
                  }}
                  placeholder="e.g. Leads, Properties, Bookings"
                  placeholderTextColor={subTextColor}
                  value={newAllowedModules}
                  onChangeText={setNewAllowedModules}
                />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
              <TouchableOpacity
                onPress={() => setIsAddModalOpen(false)}
                style={{
                  flex: 1,
                  height: 42,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: borderCol,
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: subTextColor, fontWeight: '600', fontSize: 13 }}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleAddRole}
                disabled={addLoading}
                style={{
                  flex: 1,
                  height: 42,
                  borderRadius: 8,
                  backgroundColor: adminTheme.brand,
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                {addLoading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Add Role</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </View>
  );
}
