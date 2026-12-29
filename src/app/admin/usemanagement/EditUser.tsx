import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    TextInput,
    ActivityIndicator,
    Switch,
    Modal,
    Pressable,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../theme/adminTheme';
import {
    ArrowLeft,
    Check,
    Shield,
    Mail,
    Phone,
    UserCheck,
} from 'lucide-react-native';
import { userManagementService } from '../../../admin/services/userManagementService';
import { useBottomNavSpacing } from '../../../hooks/useBottomNavSpacing';
import { usePermissions } from '../../../authorization/hooks/usePermission';
import { useUserStore } from '../../../admin/store/useUserStore';

import { useAuthStore } from '../../../auth/store/authStore';
import PasswordInput from '../../../auth/components/PasswordInput';
interface LocalParams {
    userId: string;
    username: string;
    email: string;
    phone: string;
    role: string;
    isActive: string;
}

export default function EditUser() {
    const router = useRouter();
    const params = useLocalSearchParams<Partial<LocalParams>>();
    const { isDark } = useTheme();
    const adminTheme = getAdminTheme(isDark);
    const { bottomSpacing } = useBottomNavSpacing();
    const { isAdmin, isPartner, hasModuleAccess, can } = usePermissions();

    const canEditUser = isAdmin || isPartner || (hasModuleAccess('User Management') && can('Edit', '/admin/usemanagement/ManageUsers'));

    useEffect(() => {
        if (!useAuthStore.getState().isAuthenticated) return; // logged out: AuthGuard handles routing
        if (!canEditUser) {
            router.replace('/admin/dashboard');
        }
    }, [canEditUser, router]);

    const bgColor = adminTheme.primaryBg;
    const cardBg = adminTheme.cardBg;
    const textColor = adminTheme.textPrimary;
    const subTextColor = adminTheme.textSecondary;
    const borderCol = adminTheme.border;

    const [saving, setSaving] = useState(false);
    // Web EditUser lead hand-over (Agent / Sales → custom role with assigned leads)
    const [leadPrompt, setLeadPrompt] = useState<null | {
        message: string;
        leadCount: number;
        openPendingCount: number;
        bookedClosedCount: number;
        candidates: { id: number; name: string; email?: string }[];
    }>(null);
    const [leadResolution, setLeadResolution] = useState<'keep' | 'reassign' | 'unassign'>('reassign');
    const [leadScope, setLeadScope] = useState<'all' | 'open' | 'booked-closed'>('open');
    const [reassignTo, setReassignTo] = useState<number | null>(null);
    const [form, setForm] = useState({
        username: params.username || '',
        email: params.email || '',
        phone: params.phone || '',
        role: params.role || 'Agent',
        isActive: params.isActive === 'true',
        password: '',
    });


    // Web ViewBag.Roles: the role list the API scopes for this user (custom roles included)
    const storeRoles = useUserStore((s) => s.availableRoles);
    const availableRoles: string[] = Array.from(new Set([...(storeRoles.length ? storeRoles : (isPartner ? ['Agent', 'Sales'] : ['Admin', 'Agent', 'Partner', 'Sales'])), ...(params.role ? [params.role] : [])]));

    const handleUpdateUser = async (leadChoice?: {
        leadResolution: 'keep' | 'reassign' | 'unassign';
        leadScope?: 'all' | 'open' | 'booked-closed';
        reassignLeadsToUserId?: number;
    }) => {
        if (!params.userId) return;
        if (!form.username.trim() || !form.email.trim()) {
            Toast.show({
                type: 'error',
                text1: 'Validation Error',
                text2: 'Username and email are required.',
            });
            return;
        }

        if (form.password.trim() && form.password.trim().length < 6) {
            Toast.show({
                type: 'error',
                text1: 'Validation Error',
                text2: 'Password must be at least 6 characters if provided.',
            });
            return;
        }

        setSaving(true);
        try {
            const payload: any = {
                username: form.username.trim(),
                email: form.email.trim(),
                role: form.role,
                isActive: form.isActive,
                phone: form.phone.trim() || undefined,
            };
            if (form.password.trim()) {
                payload.password = form.password.trim();
            }
            if (leadChoice) Object.assign(payload, leadChoice);

            const res = await userManagementService.updateUser(Number(params.userId), payload);
            if (res && res.requiresLeadResolution) {
                setLeadResolution('reassign');
                setLeadScope((res.openPendingCount ?? 0) > 0 ? 'open' : 'all');
                setReassignTo(null);
                setLeadPrompt({
                    message: res.message,
                    leadCount: res.leadCount ?? 0,
                    openPendingCount: res.openPendingCount ?? 0,
                    bookedClosedCount: res.bookedClosedCount ?? 0,
                    candidates: res.candidates ?? [],
                });
                return;
            }
            if (res && res.success) {
                setLeadPrompt(null);
                Toast.show({
                    type: 'success',
                    text1: 'User Updated',
                    text2: res.message || 'User updated successfully!',
                });
                router.back();
            } else {
                Toast.show({
                    type: 'error',
                    text1: 'Update Failed',
                    text2: res.message || 'Failed to update user',
                });
            }
        } catch (err: any) {
            console.error('Error updating user:', err);
            Toast.show({
                type: 'error',
                text1: 'Server Error',
                text2: err?.response?.data?.message || err.message || 'Server error updating user',
            });
        } finally {
            setSaving(false);
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: bgColor }}>
            {/* Top Header */}
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: 16,
                    paddingTop: 16,
                    paddingBottom: 12,
                    borderBottomWidth: 1,
                    borderBottomColor: borderCol,
                    backgroundColor: cardBg,
                    gap: 12,
                }}
            >
                <TouchableOpacity onPress={() => router.back()} style={{ padding: 4 }}>
                    <ArrowLeft size={22} color={textColor} />
                </TouchableOpacity>
                <Text style={{ fontSize: 18, fontWeight: '700', color: textColor }}>
                    Edit User: {params.username}
                </Text>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled"
                style={{ flex: 1 }}
                contentContainerStyle={{ padding: 16, paddingBottom: bottomSpacing, flexGrow: 1 }}
                showsVerticalScrollIndicator={false}
            >
                <View
                    style={{
                        backgroundColor: cardBg,
                        borderRadius: 18,
                        borderWidth: 1,
                        borderColor: borderCol,
                        padding: 20,
                        gap: 16,
                    }}
                >
                    {/* Username Input */}
                    <View style={{ gap: 4 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: subTextColor }}>USERNAME *</Text>
                        <TextInput
                            style={{
                                height: 44,
                                borderRadius: 10,
                                borderWidth: 1,
                                borderColor: borderCol,
                                paddingHorizontal: 12,
                                color: textColor,
                                backgroundColor: bgColor,
                                fontSize: 13,
                            }}
                            placeholder="Enter username"
                            placeholderTextColor={subTextColor}
                            value={form.username}
                            onChangeText={(val) => setForm((prev) => ({ ...prev, username: val }))}
                        />
                    </View>

                    {/* Email Input */}
                    <View style={{ gap: 4 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: subTextColor }}>EMAIL ADDRESS *</Text>
                        <TextInput
                            style={{
                                height: 44,
                                borderRadius: 10,
                                borderWidth: 1,
                                borderColor: borderCol,
                                paddingHorizontal: 12,
                                color: subTextColor,
                                backgroundColor: bgColor,
                                fontSize: 13,
                                opacity: 0.8,
                            }}
                            editable={false}
                            accessibilityHint="The email address can't be changed"
                            placeholder="email@example.com"
                            placeholderTextColor={subTextColor}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            value={form.email}
                        />
                        <Text style={{ fontSize: 12, color: subTextColor }}>
                            This is the sign-in email, so it can’t be changed.
                        </Text>
                    </View>

                    {/* Phone Input */}
                    <View style={{ gap: 4 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: subTextColor }}>PHONE NUMBER</Text>
                        <TextInput
                            style={{
                                height: 44,
                                borderRadius: 10,
                                borderWidth: 1,
                                borderColor: borderCol,
                                paddingHorizontal: 12,
                                color: textColor,
                                backgroundColor: bgColor,
                                fontSize: 13,
                            }}
                            placeholder="Enter phone number"
                            placeholderTextColor={subTextColor}
                            keyboardType="phone-pad"
                            value={form.phone}
                            onChangeText={(val) => setForm((prev) => ({ ...prev, phone: val }))}
                        />
                    </View>

                    {/* Optional Password Change Input */}
                    <View style={{ gap: 4 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: subTextColor }}>PASSWORD (OPTIONAL)</Text>
                        <PasswordInput
                            containerStyle={{
                                height: 44,
                                borderRadius: 10,
                                borderWidth: 1,
                                borderColor: borderCol,
                                paddingHorizontal: 12,
                                backgroundColor: bgColor,
                            }}
                            placeholder="Leave blank to keep current password"
                            placeholderTextColor={subTextColor}
                            value={form.password}
                            onChangeText={(val) => setForm((prev) => ({ ...prev, password: val }))}
                            style={{ fontSize: 13 }}
                            subject="new password"
                        />
                    </View>

                    {/* Role Select Buttons */}
                    <View style={{ gap: 6 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: subTextColor }}>USER ROLE *</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                            {availableRoles.map((r) => {
                                const isSelected = form.role === r;
                                return (
                                    <TouchableOpacity
                                        key={r}
                                        onPress={() => setForm((prev) => ({ ...prev, role: r }))}
                                        style={{
                                            paddingHorizontal: 14,
                                            paddingVertical: 10,
                                            borderRadius: 10,
                                            alignItems: 'center',
                                            borderWidth: 1,
                                            borderColor: isSelected ? textColor : borderCol,
                                            backgroundColor: isSelected ? textColor : bgColor,
                                        }}
                                    >
                                        <Text style={{ fontSize: 12, fontWeight: '700', color: isSelected ? bgColor : textColor }}>
                                            {r}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>

                    {/* Active Switch */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 }}>
                        <View>
                            <Text style={{ fontSize: 13, fontWeight: '700', color: textColor }}>Account Active Status</Text>
                            <Text style={{ fontSize: 11, color: subTextColor, marginTop: 2 }}>
                                Set inactive to restrict account access
                            </Text>
                        </View>
                        <Switch
                            value={form.isActive}
                            onValueChange={(val) => setForm((prev) => ({ ...prev, isActive: val }))}
                            trackColor={{ false: borderCol, true: adminTheme.brand }}
                            thumbColor="#ffffff"
                        />
                    </View>

                    {/* Action Save Button */}
                    <TouchableOpacity
                        disabled={saving}
                        onPress={() => handleUpdateUser()}
                        style={{
                            backgroundColor: adminTheme.brand,
                            padding: 12,
                            borderRadius: 12,
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexDirection: 'row',
                            gap: 8,
                            marginTop: 6,
                            opacity: saving ? 0.6 : 1,
                        }}
                    >
                        {saving ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                            <>
                                <Check size={16} color="#ffffff" />
                                <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 13 }}>Save Changes</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>
            </ScrollView>

            {/* Lead hand-over sheet (web EditUser "requiresLeadResolution") */}
            <Modal visible={!!leadPrompt} transparent animationType="slide" onRequestClose={() => setLeadPrompt(null)}>
                <View style={{ flex: 1, backgroundColor: 'rgba(2,6,23,0.5)', justifyContent: 'flex-end' }}>
                    <Pressable style={{ flex: 1 }} onPress={() => setLeadPrompt(null)} />
                    <View style={{ backgroundColor: cardBg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 28, maxHeight: '85%' }}>
                        <View style={{ width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 12, backgroundColor: borderCol }} />
                        <Text style={{ fontSize: 18, fontWeight: '800', color: textColor }}>Assigned leads</Text>
                        <Text style={{ fontSize: 13, color: subTextColor, marginTop: 4 }}>{leadPrompt?.message}</Text>
                        <ScrollView keyboardShouldPersistTaps="handled" style={{ marginTop: 14 }} contentContainerStyle={{ gap: 16, paddingBottom: 8 }}>
                            {[
                                { title: 'WHAT TO DO', value: leadResolution, set: (v: any) => setLeadResolution(v), options: [
                                    { value: 'reassign', label: 'Reassign' },
                                    { value: 'unassign', label: 'Unassign' },
                                    { value: 'keep', label: 'Keep assigned' },
                                ] },
                                ...(leadResolution !== 'keep' ? [{ title: 'WHICH LEADS', value: leadScope, set: (v: any) => setLeadScope(v), options: [
                                    { value: 'open', label: `Open / pending (${leadPrompt?.openPendingCount ?? 0})` },
                                    { value: 'booked-closed', label: `Booked / closed (${leadPrompt?.bookedClosedCount ?? 0})` },
                                    { value: 'all', label: `All (${leadPrompt?.leadCount ?? 0})` },
                                ] }] : []),
                            ].map((sec) => (
                                <View key={sec.title}>
                                    <Text style={{ fontSize: 11, fontWeight: '700', color: subTextColor, letterSpacing: 0.4, marginBottom: 8 }}>{sec.title}</Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                        {sec.options.map((o) => {
                                            const on = sec.value === o.value;
                                            return (
                                                <TouchableOpacity key={o.value} onPress={() => sec.set(o.value)} style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, justifyContent: 'center', borderColor: on ? textColor : borderCol, backgroundColor: on ? textColor : bgColor }}>
                                                    <Text style={{ fontSize: 13, fontWeight: '600', color: on ? bgColor : textColor }}>{o.label}</Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                </View>
                            ))}
                            {leadResolution === 'reassign' && (
                                <View>
                                    <Text style={{ fontSize: 11, fontWeight: '700', color: subTextColor, letterSpacing: 0.4, marginBottom: 8 }}>REASSIGN TO</Text>
                                    {(leadPrompt?.candidates ?? []).length === 0 ? (
                                        <Text style={{ fontSize: 12, color: subTextColor }}>No other active agent in this team.</Text>
                                    ) : (
                                        (leadPrompt?.candidates ?? []).map((c) => {
                                            const on = reassignTo === c.id;
                                            return (
                                                <TouchableOpacity key={c.id} onPress={() => setReassignTo(c.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: on ? textColor : borderCol, marginBottom: 8 }}>
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={{ fontSize: 14, fontWeight: '600', color: textColor }}>{c.name}</Text>
                                                        {!!c.email && <Text style={{ fontSize: 11, color: subTextColor }}>{c.email}</Text>}
                                                    </View>
                                                    {on && <Check size={16} color={textColor} />}
                                                </TouchableOpacity>
                                            );
                                        })
                                    )}
                                </View>
                            )}
                        </ScrollView>
                        <TouchableOpacity
                            disabled={saving || (leadResolution === 'reassign' && !reassignTo)}
                            onPress={() =>
                                handleUpdateUser({
                                    leadResolution,
                                    leadScope: leadResolution === 'keep' ? undefined : leadScope,
                                    reassignLeadsToUserId: leadResolution === 'reassign' && reassignTo ? reassignTo : undefined,
                                })
                            }
                            style={{ marginTop: 12, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: adminTheme.brand, opacity: saving || (leadResolution === 'reassign' && !reassignTo) ? 0.5 : 1 }}
                        >
                            {saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>Save changes</Text>}
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </View>
    );
}
