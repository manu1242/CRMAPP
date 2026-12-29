import React, { useCallback, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { useRouter, usePathname, useSegments } from 'expo-router';
import { LayoutDashboard, CalendarCheck, Target, Settings, LayoutGrid } from 'lucide-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { getAdminTheme } from '../../theme/adminTheme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUpdateStore } from '../../hooks/useUpdateStore';
import { useAuthStore } from '../../auth/store/authStore';
import { usePermissions } from '../../authorization/hooks/usePermission';
import { usePermissionStore } from '../../authorization/store/permissionStore';
import { usePartnerPlanEligibility } from '../hooks/usePartnerPlanEligibility';
import { triggerHaptic } from '../../utils/haptics';
import { useHeaderScrollStore } from '../store/useHeaderScrollStore';
import { goHome } from '../../navigation/safeNavigation';
import { useResponsive } from '../../hooks/useResponsive';

interface BottomNavProps {
  active: 'dashboard' | 'attendance' | 'leads' | 'settings' | 'profile' | 'none';
  /** Opens the "More" bottom sheet (same sheet as the header menu icon). */
  onMorePress?: () => void;
  /** Highlights the More button while the sheet is open. */
  isMenuOpen?: boolean;
}

const BottomNav = React.memo(({ active, onMorePress, isMenuOpen = false }: BottomNavProps) => {
  const router = useRouter();
  const pathname = usePathname();
  const segments = useSegments();
  const { isDark } = useTheme();
  const adminTheme = getAdminTheme(isDark);
  const insets = useSafeAreaInsets();
  const { isSmallPhone, isTablet } = useResponsive();
  const isUpdateAvailable = useUpdateStore((state) => state.isUpdateAvailable);

  const user = useAuthStore((state) => state.user);
  const role = user?.role?.trim()?.toLowerCase() || '';
  const { isPartner, isAgent, isAdmin, canSeeRoute } = usePermissions();
  const myPermissions = usePermissionStore((s) => s.myPermissions);
  const { isEligible: hasPartnerPlanEligibility } = usePartnerPlanEligibility();
  const isPartnerEligible = (role === 'partner' || isPartner) && hasPartnerPlanEligibility;

  // Users moved out of the bottom bar (it lives under Menu → User Management); Attendance takes its place
  const canViewSettings = isAdmin;

  const navigateToDashboard = useCallback(() => {
    triggerHaptic('selection');
    useHeaderScrollStore.getState().resetHeader();

    const cleanPath = (pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
    const isActualDashboard =
      cleanPath === 'admin/dashboard' ||
      cleanPath === 'admin/partnerdashboard' ||
      (segments.length === 2 &&
        segments[0] === 'admin' &&
        (segments[1]?.toLowerCase() === 'dashboard' || segments[1]?.toLowerCase() === 'partnerdashboard'));

    // Already on the home dashboard — nothing to do (and never pop out of the app)
    if (isActualDashboard) return;

    // From any screen, however deep the stack: go straight to the home dashboard and clear the
    // screens above it (previously Home walked back one screen at a time).
    if (isPartnerEligible) {
      goHome('/admin/PartnerDashboard');
    } else if (role === 'agent' || role === 'sales' || isAgent || role === 'partner' || isPartner) {
      goHome({ pathname: '/admin/dashboard', params: { tab: 'sales' } });
    } else {
      goHome('/admin/dashboard');
    }
  }, [role, isPartner, isPartnerEligible, isAgent, pathname, segments]);

  // Web parity: "My Attendance" (Attendance/Calendar, never for Admin) else "Agent Attendance"
  // (Attendance/AgentList), per the role's web permissions; no tab when the role has neither.
  const attendanceRoute = useMemo(() => {
    if (!myPermissions) return role === 'admin' ? '/admin/attendance/AgentAttendance' : null;
    if (myPermissions.isAdmin && !myPermissions.menuAccess) return '/admin/attendance/AgentAttendance';
    if (!myPermissions.isAdmin && canSeeRoute('/admin/attendance/AgentCalender')) return '/admin/attendance/AgentCalender';
    if (canSeeRoute('/admin/attendance/AgentAttendance')) return '/admin/attendance/AgentAttendance';
    return null;
    // myPermissions: re-evaluate when permissions sync from the web
  }, [role, isAdmin, canSeeRoute, myPermissions]);

  const navigateToAttendance = useCallback(() => {
    triggerHaptic('selection');
    if (active === 'attendance' || !attendanceRoute) return;
    router.navigate(attendanceRoute as any);
  }, [router, active, attendanceRoute]);

  // Leads tab opens the leads list directly (web Leads/Index), only for roles that can see it.
  const canViewLeads = useMemo(
    () => (myPermissions ? canSeeRoute('/admin/leads') : role === 'admin'),
    // myPermissions: re-evaluate when permissions sync from the web
    [role, canSeeRoute, myPermissions]
  );

  const navigateToLeads = useCallback(() => {
    triggerHaptic('selection');
    if (!canViewLeads) return;
    const onLeadsList = (pathname || '').replace(/\/+$/, '').toLowerCase() === '/admin/leads';
    if (onLeadsList) return;
    router.navigate('/admin/leads' as any);
  }, [router, canViewLeads, pathname]);

  const navigateToSettings = useCallback(() => {
    if (!canViewSettings) return;
    triggerHaptic('selection');
    if (active === 'settings') return;
    router.navigate('/admin/settings' as any);
  }, [router, active, canViewSettings]);

  const openMoreSheet = useCallback(() => {
    triggerHaptic('selection');
    onMorePress?.();
  }, [onMorePress]);

  // Color tokens matching the capsule dock style with Green active state in both Light & Dark modes
  const GREEN = '#10b981';

  const dockBg = isDark ? 'rgba(30, 30, 36, 0.94)' : 'rgba(255, 255, 255, 0.95)';
  const dockBorder = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)';

  const activeCapsuleBg = isDark ? 'rgba(16, 185, 129, 0.18)' : 'rgba(16, 185, 129, 0.14)';
  const activeTextColor = GREEN;
  const inactiveTextColor = isDark ? 'rgba(255, 255, 255, 0.55)' : 'rgba(0, 0, 0, 0.50)';

  const activeIconColor = GREEN;
  const inactiveIconColor = isDark ? 'rgba(255, 255, 255, 0.55)' : 'rgba(0, 0, 0, 0.45)';

  const bottomOffset = Platform.select({
    ios: 6,
    android: 12,
    default: 10,
  });

  const isHomeActive = active === 'dashboard';
  const isAttendanceActive = active === 'attendance';
  const isLeadsActive = active === 'leads';
  const isSettingsActive = active === 'settings';
  const isMoreActive = isMenuOpen;

  return (
    <View
      style={[
        styles.outerWrapper,
        {
          bottom: bottomOffset,
          left: isSmallPhone ? 10 : 16,
          right: isSmallPhone ? 10 : 16,
          gap: isSmallPhone ? 6 : 10,
          maxWidth: isTablet ? 540 : undefined,
          alignSelf: isTablet ? 'center' : undefined,
        },
      ]}
    >
      {/* ── 1. Main Left Pill Dock (Home, User, Setting) ── */}
      <View
        style={[
          styles.mainDock,
          isSmallPhone && { height: 56, borderRadius: 28, paddingHorizontal: 4 },
          {
            backgroundColor: dockBg,
            borderColor: dockBorder,
          },
        ]}
      >
        {/* Home Tab */}
        <TouchableOpacity
          onPress={navigateToDashboard}
          activeOpacity={0.75}
          style={[
            styles.tabItem,
            isSmallPhone && { height: 46, borderRadius: 23 },
            isHomeActive && [styles.activeTabCapsule, { backgroundColor: activeCapsuleBg }],
          ]}
        >
          <LayoutDashboard
            size={isSmallPhone ? 16 : 18}
            color={isHomeActive ? activeIconColor : inactiveIconColor}
            strokeWidth={isHomeActive ? 2.3 : 1.9}
          />
          <Text
            style={[
              styles.tabLabel,
              isSmallPhone && { fontSize: 9 },
              {
                color: isHomeActive ? activeTextColor : inactiveTextColor,
                fontWeight: isHomeActive ? '700' : '500',
              },
            ]}
          >
            Home
          </Text>
        </TouchableOpacity>

        {/* Attendance Tab */}
        {!!attendanceRoute && (
        <TouchableOpacity
          onPress={navigateToAttendance}
          activeOpacity={0.75}
          style={[
            styles.tabItem,
            isSmallPhone && { height: 46, borderRadius: 23 },
            isAttendanceActive && [styles.activeTabCapsule, { backgroundColor: activeCapsuleBg }],
          ]}
        >
          <CalendarCheck
            size={isSmallPhone ? 16 : 18}
            color={isAttendanceActive ? activeIconColor : inactiveIconColor}
            strokeWidth={isAttendanceActive ? 2.3 : 1.9}
          />
          <Text
            style={[
              styles.tabLabel,
              isSmallPhone && { fontSize: 9 },
              {
                color: isAttendanceActive ? activeTextColor : inactiveTextColor,
                fontWeight: isAttendanceActive ? '700' : '500',
              },
            ]}
          >
            Attendance
          </Text>
        </TouchableOpacity>
        )}

        {/* Leads Tab — straight to the leads list */}
        {canViewLeads && (
          <TouchableOpacity
            onPress={navigateToLeads}
            activeOpacity={0.75}
            style={[
              styles.tabItem,
              isSmallPhone && { height: 46, borderRadius: 23 },
              isLeadsActive && [styles.activeTabCapsule, { backgroundColor: activeCapsuleBg }],
            ]}
            accessibilityRole="button"
            accessibilityLabel="Leads"
          >
            <Target
              size={isSmallPhone ? 16 : 18}
              color={isLeadsActive ? activeIconColor : inactiveIconColor}
              strokeWidth={isLeadsActive ? 2.3 : 1.9}
            />
            <Text
              style={[
                styles.tabLabel,
                isSmallPhone && { fontSize: 9 },
                {
                  color: isLeadsActive ? activeTextColor : inactiveTextColor,
                  fontWeight: isLeadsActive ? '700' : '500',
                },
              ]}
            >
              Leads
            </Text>
          </TouchableOpacity>
        )}

        {/* Setting Tab (Purely for Admin) */}
        {canViewSettings && (
          <TouchableOpacity
            onPress={navigateToSettings}
            activeOpacity={0.75}
            style={[
              styles.tabItem,
              isSmallPhone && { height: 46, borderRadius: 23 },
              isSettingsActive && [styles.activeTabCapsule, { backgroundColor: activeCapsuleBg }],
            ]}
          >
            <View style={styles.iconContainer}>
              <Settings
                size={isSmallPhone ? 16 : 18}
                color={isSettingsActive ? activeIconColor : inactiveIconColor}
                strokeWidth={isSettingsActive ? 2.3 : 1.9}
              />
              {isUpdateAvailable && <View style={styles.updateDot} />}
            </View>
            <Text
              style={[
                styles.tabLabel,
                isSmallPhone && { fontSize: 9 },
                {
                  color: isSettingsActive ? activeTextColor : inactiveTextColor,
                  fontWeight: isSettingsActive ? '700' : '500',
                },
              ]}
            >
              Settings
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ── 2. Separate Right Floating "More" Button — opens the More bottom sheet ── */}
      {!!onMorePress && (
        <TouchableOpacity
          onPress={openMoreSheet}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="More menu"
          style={[
            styles.profileButton,
            isSmallPhone && { width: 56, height: 56, borderRadius: 28 },
            {
              backgroundColor: isMoreActive
                ? (isDark ? 'rgba(16, 185, 129, 0.22)' : 'rgba(16, 185, 129, 0.16)')
                : dockBg,
              borderColor: isMoreActive ? GREEN : dockBorder,
            },
          ]}
        >
          <View style={styles.iconContainer}>
            <LayoutGrid
              size={isSmallPhone ? 18 : 20}
              color={isMoreActive ? GREEN : inactiveIconColor}
              strokeWidth={isMoreActive ? 2.4 : 2}
            />
          </View>
          <Text
            style={[
              styles.profileLabel,
              isSmallPhone && { fontSize: 9 },
              {
                color: isMoreActive ? GREEN : inactiveTextColor,
                fontWeight: isMoreActive ? '700' : '500',
              },
            ]}
          >
            More
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  outerWrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 100,
  },
  mainDock: {
    flex: 1,
    height: 62,
    borderRadius: 31,
    borderWidth: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  tabItem: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 2,
  },
  activeTabCapsule: {
    // Pill capsule style highlighting active tab
  },
  tabLabel: {
    fontSize: 10,
    letterSpacing: 0.1,
  },
  iconContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileButton: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  profileLabel: {
    fontSize: 10,
    letterSpacing: 0.1,
  },
  updateDot: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#ef4444',
  },
  notificationDot: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#ef4444',
  },
});

BottomNav.displayName = 'AdminBottomNav';
export default BottomNav;

export { BottomMenuSheet } from './BottomMenuSheet';
