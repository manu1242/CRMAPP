import { startPermissionSync, syncPermissionsNow, checkPermissionsVersion } from '../authorization/permissionSync';
import { startPermissionCache } from '../authorization/permissionCache';
import 'react-native-gesture-handler';
import React, { useEffect, useRef } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { initRemoteConfig } from '../api/remoteConfig';
import { DarkTheme, DefaultTheme, ThemeProvider as ExpoThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { Stack, useRouter, useSegments, usePathname, useNavigationContainerRef } from 'expo-router';
import Toast, { SuccessToast, ErrorToast, InfoToast } from 'react-native-toast-message';
import { setupInterceptors } from '../api/interceptors';
import { installSafeRouter, setActiveNavigationContext, resetNavigationLock } from '../navigation/safeNavigation';
import { useDashboardTabStore } from '../admin/store/useDashboardTabStore';

// Globally install duplicate navigation protection and stack deduplication
installSafeRouter();
import { useAuthStore } from '../auth/store/authStore';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '../contexts/ThemeContext';
import { NetworkProvider, useNetwork } from '../contexts/NetworkContext';
import { CustomAlertProvider } from '../components/CustomAlertProvider';
import { GlobalNavigationHandler } from '../components/GlobalNavigationHandler';
import { DeviceNotificationService } from '../Services/DeviceNotificationService';

import { WifiOff, X } from 'lucide-react-native';
import '../styles/globals.css';
import { wrapObserveRoot } from '../api/observe';

// Initialize Axios interceptors
setupInterceptors();

import { QueryPersister } from '../api/queryPersister';
import { queryClient } from '../api/queryClient';

SplashScreen.preventAutoHideAsync();

// Configure TanStack onlineManager with NetInfo listener for network state changes
onlineManager.setEventListener((setOnline) => {
  return NetInfo.addEventListener((state) => {
    // Connected to Wi-Fi/mobile but no real internet (captive portal, dead signal) → pause queries instead of
    // letting each one wait for the timeout and retry. null reachability = unknown yet → assume online.
    setOnline(state.isConnected !== false && state.isInternetReachable !== false);
  });
});

// Restore persisted cache on app start
QueryPersister.restoreCache(queryClient);

// Persist the cache at most every 30s while in use, and right away when the app goes to the background.
// (Saving on every cache event serialised the whole cache every 2s and caused jank on low-end Android.)
queryClient.getQueryCache().subscribe(() => {
  QueryPersister.saveCache(queryClient);
});
AppState.addEventListener('change', (state) => {
  if (state === 'background' || state === 'inactive') QueryPersister.flush(queryClient);
});

// Custom Toast configuration with multi-line message support
const toastConfig = {
  success: (props: any) => (
    <SuccessToast
      {...props}
      style={{
        borderLeftColor: '#10B981',
        minHeight: 60,
        height: 'auto',
        paddingVertical: 10,
        width: '92%',
        maxWidth: 420,
      }}
      contentContainerStyle={{ paddingHorizontal: 16 }}
      text1Style={{ fontSize: 14, fontWeight: '700' }}
      text2Style={{ fontSize: 12.5, color: '#4B5563', lineHeight: 18 }}
      text1NumberOfLines={2}
      text2NumberOfLines={4}
    />
  ),
  error: (props: any) => (
    <ErrorToast
      {...props}
      style={{
        borderLeftColor: '#EF4444',
        minHeight: 60,
        height: 'auto',
        paddingVertical: 10,
        width: '92%',
        maxWidth: 420,
      }}
      contentContainerStyle={{ paddingHorizontal: 16 }}
      text1Style={{ fontSize: 14, fontWeight: '700' }}
      text2Style={{ fontSize: 12.5, color: '#4B5563', lineHeight: 18 }}
      text1NumberOfLines={2}
      text2NumberOfLines={4}
    />
  ),
  info: (props: any) => (
    <InfoToast
      {...props}
      style={{
        borderLeftColor: '#3B82F6',
        minHeight: 60,
        height: 'auto',
        paddingVertical: 10,
        width: '92%',
        maxWidth: 420,
      }}
      contentContainerStyle={{ paddingHorizontal: 16 }}
      text1Style={{ fontSize: 14, fontWeight: '700' }}
      text2Style={{ fontSize: 12.5, color: '#4B5563', lineHeight: 18 }}
      text1NumberOfLines={2}
      text2NumberOfLines={4}
    />
  ),
};

// Auth-aware navigation guard component
function AuthGuardLayout() {
  const router = useRouter();
  const segments = useSegments();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);
  const authStatus = useAuthStore((state) => state.authStatus);
  const user = useAuthStore((state) => state.user);
  const isImpersonating = useAuthStore((state) => state.isImpersonating);

  // ── Impersonation-stop guard ──────────────────────────────────────────────
  // When impersonation ends, the auth state briefly has role='partner' + isImpersonating=false
  // while still on an /admin/* route. We suppress the guard for 800ms so InnerLayout's
  // useEffect can navigate to /admin/dashboard before the guard fires.
  const prevImpersonatingRef = useRef(isImpersonating);
  const suppressGuardRef = useRef(false);

  useEffect(() => {
    if (prevImpersonatingRef.current === true && isImpersonating === false) {
      // Impersonation just stopped — suppress the unauthorized guard briefly
      suppressGuardRef.current = true;
      const t = setTimeout(() => { suppressGuardRef.current = false; }, 800);
      prevImpersonatingRef.current = false;
      return () => clearTimeout(t);
    }
    prevImpersonatingRef.current = isImpersonating;
  }, [isImpersonating]);
  // ─────────────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (isLoading || authStatus === 'initializing' || authStatus === 'authenticating' || authStatus === 'loading-profile') {
      return; // Wait until session/auth state machine has completely resolved
    }
    if (suppressGuardRef.current) return; // Suppress during impersonation-stop transition

    // Universal public screens that should never be redirected away from
    if (segments[0] === 'privacy' || segments[0] === 'refund-policy' || segments[0] === 'terms') return;

    const publicRoutes = ['login', 'main-login', 'register', 'forgot-password', 'reset-password', 'index', '', 'InquiryForm'];
    const inPublicRoute = publicRoutes.includes(segments[0] as string) || segments[0] === undefined;
    const role = user?.role?.trim()?.toLowerCase();

    if (isAuthenticated && inPublicRoute) {
      // Signed in but on a public/auth screen → the web's landing page for the role
      // (Admin → dashboard, Partner → leads, staff → My Targets; see postLoginRoute)
      router.replace((!role && isImpersonating ? '/admin/dashboard' : postLoginRoute(user)) as any);
    } else if (!isAuthenticated && !inPublicRoute) {
      // User is not logged in but on a protected screen — send to login
      router.replace('/main-login');
    } else if (isAuthenticated && !inPublicRoute) {
      // Namespace guards
      if (segments[0] === 'superadmin' && role !== 'superadmin') {
        if (!isImpersonating) {
          Toast.show({
            type: 'error',
            text1: 'Unauthorized',
            text2: 'You do not have permission to access superadmin pages.',
          });
        }
        if (role === 'partner') {
          router.replace('/admin/PartnerDashboard');
        } else {
          router.replace('/admin/dashboard');
        }
      } else if (segments[0] === 'admin' && role === 'superadmin' && !isImpersonating) {
        // Superadmin outside impersonation goes to superadmin dashboard
        router.replace('/superadmin/dashboard');
      } else if (segments[0] === 'select-workspace') {
        if (role === 'superadmin') {
          router.replace('/superadmin/dashboard');
        } else if (role === 'partner') {
          router.replace('/admin/PartnerDashboard');
        } else if (role || isImpersonating) {
          router.replace('/admin/dashboard');
        }
      }
    }
  }, [isAuthenticated, isLoading, authStatus, segments, user, isImpersonating]);

  return null;
}

import SuperAdminHeader from '../superadmin/components/Header';
import SuperAdminBottomNav from '../superadmin/components/BottomNav';
import AdminHeader from '../admin/components/Header';
import AdminBottomNav from '../admin/components/BottomNav';
import { BottomMenuSheet } from '../admin/components/BottomMenuSheet';
import { postLoginRoute } from '../auth/utils/postLoginRoute';
import { checkHeaderVisibility } from '../config/headerVisibility';
import { View, StatusBar, Text, TouchableOpacity, Alert, Modal, ActivityIndicator, Platform, AppState } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { NavigationBar } from 'expo-navigation-bar';
import { LogOut } from 'lucide-react-native';
import { getAdminTheme, getSuperAdminTheme } from '../theme/adminTheme';
import { SafeAreaView } from 'react-native-safe-area-context';
import { renewSessionInUse } from '../auth/services/TokenRefresher';
import { otaService } from '../Services/ota/otaService';
import { remoteConfigService } from '../Services/ota/remoteConfigService';
import { UpdateBanner } from '../components/ota/UpdateBanner';
import { MaintenanceModal } from '../components/ota/MaintenanceModal';
import { ForceUpdateModal } from '../components/ota/ForceUpdateModal';
import InactivityReasonModal from '../components/InactivityReasonModal';
import PromotionPopup from '../promotions/PromotionPopup';



function InnerLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const navigationRef = useNavigationContainerRef();
  const { isDark } = useTheme();
  const { isConnected } = useNetwork();
  const segments = useSegments();
  const superTheme = getSuperAdminTheme(isDark);
  const adminTheme = getAdminTheme(isDark);
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isImpersonating = useAuthStore((state) => state.isImpersonating);
  const impersonatedUsername = useAuthStore((state) => state.impersonatedUsername);
  const stopImpersonation = useAuthStore((state) => state.stopImpersonation);
  const isLoading = useAuthStore((state) => state.isLoading);
  const userRole = user?.role?.trim()?.toLowerCase();
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  const [isStopConfirmOpen, setIsStopConfirmOpen] = React.useState(false);
  const [isStopping, setIsStopping] = React.useState(false);
  const mainContainerRef = useRef<View>(null);

  // Sync global safe navigation context with active pathname and navigation container
  useEffect(() => {
    setActiveNavigationContext(navigationRef, pathname);
  }, [navigationRef, pathname]);

  const path = segments.join('/');

  // Determine header visibility using centralized configuration
  let isHeaderVisible = checkHeaderVisibility(path);

  // Direct overrides. Sales Unit lists (Quotations/Bookings/Invoices/Payments) draw their own
  // ScreenHeader, so the app header stays hidden there via headerVisibility.ts — no override.
  // User Management lists also draw their own ScreenHeader (hidden via headerVisibility.ts).
  const normalizedPath = path.toLowerCase().trim();
  if (normalizedPath.includes('payout')) {
    isHeaderVisible = false;
  }

  const hideHeader = !isHeaderVisible;

  const isSuperAdminFlow = (segments[0] as string) === 'superadmin' ||
    (['profile', 'change-password', 'select-workspace'].includes(segments[0] as string) && userRole === 'superadmin');

  const isAdminFlow = (segments[0] as string) === 'admin' ||
    (['profile', 'change-password', 'select-workspace'].includes(segments[0] as string) && userRole !== 'superadmin');

  const activeBg = isSuperAdminFlow
    ? (!hideHeader ? superTheme.secondaryBg : superTheme.primaryBg)
    : isAdminFlow
    ? (!hideHeader ? adminTheme.secondaryBg : adminTheme.primaryBg)
    : (isDark ? '#0f172a' : '#f8fafc');

  const isProfilePage = normalizedPath === '/profile' && userRole !== 'superadmin';

  const safeAreaEdges: ('top' | 'bottom' | 'left' | 'right')[] = isProfilePage
    ? ['bottom', 'left', 'right']
    : ['top', 'bottom', 'left', 'right'];

  // Sync Android System Navigation Bar & Root Background Color to match Active Theme
  useEffect(() => {
    if (Platform.OS === 'android') {
      SystemUI.setBackgroundColorAsync(activeBg).catch(() => { });
    }
  }, [activeBg]);

  // Setup OS push notification response listener (tap navigation) and foreground real-time sync
  useEffect(() => {
    // Refresh the in-app notification list + unread badge (push received, or tapped → marked read)
    const refreshNotifications = () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['unread-notifications-count'] });
      queryClient.invalidateQueries({ queryKey: ['admin-notifications'] });
    };
    const subscription = DeviceNotificationService.setupNotificationResponseHandler(
      router,
      refreshNotifications,
      refreshNotifications
    );

    return () => {
      subscription.remove();
    };
  }, [router]);

  // A tapped notification opens only once a signed-in user is inside the app — on a cold start
  // the splash screen / auth guard redirect to the dashboard first and would otherwise wipe it.
  const notificationNavReady = isAuthenticated && !isLoading && ['admin', 'superadmin'].includes(segments[0] as string);
  useEffect(() => {
    DeviceNotificationService.setNavigationReady(notificationNavReady);
  }, [notificationNavReady]);

  // Keep permissions in sync with the web's Role Management (foreground + every few minutes).
  // Admin-side users only — SuperAdmin is not role-managed.
  const syncRole = (user?.role || '').toLowerCase();
  useEffect(() => {
    if (!isAuthenticated || !syncRole || syncRole === 'superadmin') return;
    startPermissionCache(); // next launch opens instantly with the right menu (see permissionCache.ts)
    syncPermissionsNow(true);
    return startPermissionSync();
  }, [isAuthenticated, syncRole]);

  // Every screen change re-checks the web's permission fingerprint (cheap), so a permission changed
  // on the web applies as soon as the user moves around the app — not only on the 10 s poll.
  useEffect(() => {
    if (!isAuthenticated || !syncRole || syncRole === 'superadmin') return;
    checkPermissionsVersion();
  }, [pathname, isAuthenticated, syncRole]);

  // Ensure push notification registration is synced with backend upon authentication (Android + iOS)
  useEffect(() => {
    if (isAuthenticated) {
      DeviceNotificationService.init().catch((err) => {
        console.warn('[Notifications] Authenticated push init error:', err?.message);
      });
    }
  }, [isAuthenticated]);

  // Track when impersonation stops and navigate back to correct dashboard
  // Uses isLoading as a gate: navigates as soon as loading finishes after impersonation ends
  const wasImpersonatingRef = useRef(isImpersonating);
  useEffect(() => {
    // Wait until isLoading settles, then check if impersonation just ended
    if (!isLoading && wasImpersonatingRef.current === true && isImpersonating === false) {
      resetNavigationLock();
      queryClient.clear();
      useDashboardTabStore.getState().setActiveTab('admin');

      // Impersonation just ended — go back to correct dashboard
      if (userRole === 'superadmin') {
        router.replace('/superadmin/dashboard');
      } else if (userRole === 'partner') {
        router.replace('/admin/PartnerDashboard');
      } else if (userRole === 'agent' || userRole === 'sales') {
        router.replace({ pathname: '/admin/dashboard', params: { tab: 'sales' } } as any);
      } else {
        router.replace({ pathname: '/admin/dashboard', params: { tab: 'admin' } } as any);
      }
    }
    // Only update the ref when NOT loading (avoid false transitions mid-load)
    if (!isLoading) {
      wasImpersonatingRef.current = isImpersonating;
    }
  }, [isImpersonating, isLoading, userRole]);

  const isPublicRoute = ['login', 'main-login', 'register', 'forgot-password', 'reset-password', 'index', '', 'privacy', 'refund-policy', 'terms'].includes(segments[0] as string) || segments[0] === undefined;

  let activeTab: 'dashboard' | 'tenants' | 'inquiries' | 'subscriptions' | 'profile' | 'more' | 'chatbot' | 'pending-properties' = 'dashboard';
  let adminActiveTab: 'dashboard' | 'attendance' | 'leads' | 'settings' | 'profile' | 'none' = 'dashboard';

  if (path.includes('superadmin/dashboard')) {
    activeTab = 'dashboard';
  } else if (path.includes('superadmin/tenants') || path.includes('superadmin/create-tenant') || path.includes('superadmin/edit-tenant')) {
    activeTab = 'tenants';
  } else if (path.includes('superadmin/chatbot')) {
    activeTab = 'chatbot';
  } else if (path.includes('superadmin/advertisements')) {
    activeTab = 'more';
  } else if (path.includes('superadmin/pending-properties')) {
    activeTab = 'pending-properties';
  } else if (path.includes('superadmin/inquiries') || path.includes('superadmin/public-leads')) {
    activeTab = 'inquiries';
  } else if (path.includes('superadmin/subscriptions') || path.includes('superadmin/plans') || path.includes('superadmin/create-plan') || path.includes('superadmin/owner-plans') || path.includes('superadmin/owner-subscriptions')) {
    activeTab = 'subscriptions';
  } else if (path.includes('profile') || path.includes('change-password') || path.includes('superadmin/payment-config') || path.includes('superadmin/settings') || path.includes('superadmin/transactions')) {
    activeTab = 'profile';
  }

  if (path.includes('admin/dashboard') || path.toLowerCase().includes('admin/partnerdashboard')) {
    adminActiveTab = 'dashboard';
  } else if (path.includes('admin/attendance')) {
    adminActiveTab = 'attendance';
  } else if (/^admin\/leads(\/|$)/i.test(path) && !/leadintegrations/i.test(path)) {
    adminActiveTab = 'leads';
  } else if (path.includes('admin/users') || path.includes('admin/usemanagement')) {
    adminActiveTab = 'none'; // Users is no longer a bottom tab (Menu → User Management)
  } else if (path.includes('admin/settings') || path.includes('admin/paymentconfig') || path.includes('admin/bankaccountconfig')) {
    adminActiveTab = 'settings';
  } else if (path.includes('profile') || path.includes('change-password')) {
    adminActiveTab = 'profile';
  }

  const themeClass = isSuperAdminFlow ? 'superadmin-theme' : isAdminFlow ? 'admin-theme' : '';

  let headerComponent = null;
  let bottomNavComponent = null;

  if (isAuthenticated && !isPublicRoute) {
    if (isSuperAdminFlow) {
      headerComponent = !hideHeader ? <SuperAdminHeader /> : null;
      bottomNavComponent = <SuperAdminBottomNav active={activeTab} />;
    } else if (isAdminFlow) {
      headerComponent = !hideHeader ? <AdminHeader /> : null;
      bottomNavComponent = (
        <AdminBottomNav active={adminActiveTab} isMenuOpen={isMenuOpen} onMorePress={() => setIsMenuOpen(true)} />
      );
    }
  }

  const stackComponent = (
    <Stack
      screenOptions={{
        headerShown: false,
        gestureEnabled: true,
        fullScreenGestureEnabled: Platform.OS === 'ios',
        animation: Platform.OS === 'ios' ? 'default' : 'fade_from_bottom',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="main-login" />
      <Stack.Screen name="login" />
      <Stack.Screen name="register" />
      <Stack.Screen name="forgot-password" />
      <Stack.Screen name="reset-password" />
      <Stack.Screen name="change-password" />
      <Stack.Screen name="select-workspace" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="privacy" />
      <Stack.Screen name="refund-policy" />
      <Stack.Screen name="terms" />
      <Stack.Screen name="admin/dashboard" />
      <Stack.Screen name="admin/AdminNotification" />
      <Stack.Screen name="admin/PartnerDashboard" />
      <Stack.Screen name="admin/leads" />
      <Stack.Screen name="admin/leads/[id]" />
      <Stack.Screen name="admin/leads/LeadIntegrations" />
      <Stack.Screen name="admin/properties/propertydetails" />
      <Stack.Screen name="admin/SalesUnit/bookings/[id]" />
      <Stack.Screen name="admin/users" />
      <Stack.Screen name="admin/settings" />
      <Stack.Screen name="admin/paymentconfig/index" />
      <Stack.Screen name="admin/bankaccountconfig/index" />
      <Stack.Screen name="admin/chatbot/index" />
      <Stack.Screen name="admin/Tasks/index" />
      <Stack.Screen name="admin/unassigned/index" />
      <Stack.Screen name="admin/payouts/AgentPayout" />
      <Stack.Screen name="admin/payouts/PartnerPayout" />
      <Stack.Screen name="admin/teammanagement/Agent" />
      <Stack.Screen name="admin/teammanagement/AgentDetails" />
      <Stack.Screen name="admin/teammanagement/AgentLeadTracking" />
      <Stack.Screen name="admin/teammanagement/Employees" />
      <Stack.Screen name="admin/teammanagement/CreateAgent" />
      <Stack.Screen name="admin/teammanagement/channelpartner/channel" />
      <Stack.Screen name="admin/teammanagement/channelpartner/createchannel" />
      <Stack.Screen name="admin/teammanagement/channelpartner/PartnerDetails" />
      {/* SuperAdmin routes: instant transitions with animation: 'none' */}
      <Stack.Screen name="superadmin/dashboard" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/tenants" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/tenants-hub" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/tenants/[id]" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/create-tenant" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/edit-tenant/[id]" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/plans" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/create-plan" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/owner-plans" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/owner-subscriptions" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/advertisements" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/subscriptions" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/subscriptions-hub" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/inquiries" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/public-leads/index" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/public-leads/[id]" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/chatbot/index" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/pending-properties/index" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/transactions" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/payment-config" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/settings" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/profile" options={{ animation: 'none' }} />
      <Stack.Screen name="superadmin/notifications" options={{ animation: 'none' }} />
      <Stack.Screen name="admin/SalesUnit/quotation/[id]" />
      <Stack.Screen name="admin/SalesUnit/invoice/[id]" />
      <Stack.Screen name="admin/SalesUnit/invoice/GenerateInvoice" />
    </Stack>
  );

  if (isPublicRoute) {
    return (
      <ExpoThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          translucent={true}
          backgroundColor="transparent"
        />
        <NavigationBar style={isDark ? 'light' : 'dark'} />
        <View className="flex-1 bg-primary-bg" style={{ backgroundColor: activeBg }}>
          {stackComponent}
        </View>

        <GlobalNavigationHandler />
        <AuthGuardLayout />
        <Toast config={toastConfig} />
      </ExpoThemeProvider>
    );
  }

  return (
    <ExpoThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        translucent={true}
        backgroundColor="transparent"
      />
      <NavigationBar style={isDark ? 'light' : 'dark'} />
      <SafeAreaView
        className={`flex-1 bg-primary-bg ${themeClass}`}
        style={{ backgroundColor: activeBg }}
        edges={safeAreaEdges}
      >
        <View ref={mainContainerRef} style={{ flex: 1 }}>
          {headerComponent}
          {!isConnected && (
            <View style={{
              backgroundColor: '#b91c1c',
              paddingVertical: 8,
              paddingHorizontal: 16,
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 8,
            }}>
              <WifiOff size={14} color="#ffffff" />
              <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700' }}>
                Offline Mode · Showing cached data
              </Text>
            </View>
          )}
          {isImpersonating && (
            <View style={{
              backgroundColor: '#991b1b',
              paddingVertical: 8,
              paddingHorizontal: 16,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottomWidth: 1,
              borderBottomColor: '#7f1d1d',
            }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontSize: 13 }}>🕵️</Text>
                <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700' }}>
                  Impersonating: {impersonatedUsername} - Click to stop
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsStopConfirmOpen(true)}
                style={{
                  backgroundColor: '#111827',
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 6,
                }}
              >
                <Text style={{ color: '#ffffff', fontSize: 10, fontWeight: '700' }}>
                  Stop
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* CUSTOM MODAL FOR STOPPING IMPERSONATION */}
          <Modal visible={isStopConfirmOpen} transparent animationType="fade">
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
                  backgroundColor: adminTheme.cardBg || (isDark ? '#1e293b' : '#ffffff'),
                  borderRadius: 20,
                  borderWidth: 1,
                  borderColor: adminTheme.border || (isDark ? '#334155' : '#e2e8f0'),
                  padding: 24,
                  width: '100%',
                  maxWidth: 360,
                  alignItems: 'center',
                  gap: 16,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.25,
                  shadowRadius: 5,
                  elevation: 5,
                }}
              >
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 28,
                    backgroundColor: '#ef444420',
                    justifyContent: 'center',
                    alignItems: 'center',
                    borderWidth: 1,
                    borderColor: '#ef444440',
                  }}
                >
                  <LogOut size={28} color="#ef4444" />
                </View>

                <Text style={{ fontSize: 18, fontWeight: '700', color: adminTheme.textPrimary || (isDark ? '#ffffff' : '#0f172a'), textAlign: 'center' }}>
                  Stop Impersonation
                </Text>

                <Text style={{ fontSize: 13, color: adminTheme.textSecondary || (isDark ? '#94a3b8' : '#475569'), textAlign: 'center', lineHeight: 18 }}>
                  Are you sure you want to stop impersonating <Text style={{ fontWeight: '700' }}>{impersonatedUsername}</Text> and return to your original administrator context?
                </Text>

                <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: 8 }}>
                  <TouchableOpacity
                    onPress={() => setIsStopConfirmOpen(false)}
                    disabled={isStopping}
                    style={{
                      flex: 1,
                      height: 42,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: adminTheme.border || (isDark ? '#334155' : '#e2e8f0'),
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ color: adminTheme.textSecondary || (isDark ? '#94a3b8' : '#475569'), fontWeight: '600', fontSize: 13 }}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={async () => {
                      setIsStopping(true);
                      try {
                        const restoredAdmin = await stopImpersonation();
                        setIsStopConfirmOpen(false);
                        resetNavigationLock();
                        queryClient.clear();
                        useDashboardTabStore.getState().setActiveTab('admin');

                        const restoredRole = restoredAdmin?.role?.trim()?.toLowerCase();
                        if (restoredRole === 'superadmin') {
                          router.replace('/superadmin/dashboard');
                        } else {
                          router.replace({ pathname: '/admin/dashboard', params: { tab: 'admin' } } as any);
                        }
                      } catch (err) {
                        console.error('Failed stopping impersonation:', err);
                        setIsStopConfirmOpen(false);
                      } finally {
                        setIsStopping(false);
                      }
                    }}
                    disabled={isStopping}
                    style={{
                      flex: 1,
                      height: 42,
                      borderRadius: 10,
                      backgroundColor: '#ef4444',
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                  >
                    {isStopping ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Stop</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

          <View style={{ flex: 1 }}>
            {stackComponent}
          </View>
          {bottomNavComponent}
        </View>
      </SafeAreaView>
      {isAdminFlow && (
        <BottomMenuSheet isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} blurTargetRef={mainContainerRef} />
      )}
      <GlobalNavigationHandler
        isModalOpen={isMenuOpen || isStopConfirmOpen}
        onCloseModal={() => {
          if (isStopConfirmOpen) setIsStopConfirmOpen(false);
          else if (isMenuOpen) setIsMenuOpen(false);
        }}
      />
      <AuthGuardLayout />
      {/* Platform promotions: company users only, never while a SuperAdmin is signed in as someone else */}
      {isAuthenticated && isAdminFlow && !isPublicRoute && !isImpersonating && userRole !== 'superadmin' && !!user?.tenantId && !!user?.userId && (
        <PromotionPopup key={`${user.tenantId}.${user.userId}`} identity={`${user.tenantId}.${user.userId}`} pathname={pathname} paused={isMenuOpen || isStopConfirmOpen} />
      )}
      <UpdateBanner />
      <MaintenanceModal />
      <ForceUpdateModal />
      <InactivityReasonModal />
      <Toast config={toastConfig} />
    </ExpoThemeProvider>
  );
}
 
function RootLayout() {
  useEffect(() => {
    // 1. Initialize remote config and hide splash screen
    Promise.all([
      initRemoteConfig(),
      remoteConfigService.init(),
    ])
      .catch((err) => {
        console.warn('Config initialization error:', err);
      })
      .finally(() => {
        SplashScreen.hideAsync().catch((err) => {
          console.warn('Failed to hide splash screen:', err);
        });
      });

    // 2. Trigger OTA background check on startup
    otaService.checkForUpdate().catch(() => {});

    // 3. Foreground app state listener to check updates periodically
    let lastForegroundCheck = Date.now();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        renewSessionInUse().catch(() => {});
        const now = Date.now();
        // Debounce: check at most once every 15 minutes when resuming
        if (now - lastForegroundCheck > 15 * 60 * 1000) {
          lastForegroundCheck = now;
          otaService.checkForUpdate().catch(() => {});
          remoteConfigService.fetchRemoteConfig().catch(() => {});
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <ThemeProvider>
            <NetworkProvider>
              <CustomAlertProvider>
                <InnerLayout />
              </CustomAlertProvider>
            </NetworkProvider>
          </ThemeProvider>
        </SafeAreaProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

export default wrapObserveRoot(RootLayout);