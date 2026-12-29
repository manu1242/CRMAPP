import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import LottieView from 'lottie-react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuthStore } from '../auth/store/authStore';
import { useTheme } from '../contexts/ThemeContext';
import SplashView from '../auth/components/onboarding/SplashView';
import OnboardingView from '../auth/components/onboarding/OnboardingView';
import { AppInitService, AppInitResult } from '../auth/services/AppInitService';
import { useSafeObserve } from '../api/observe';
import { usePermissionStore } from '../authorization/store/permissionStore';
import { hydratePermissionsFromCache, startPermissionCache } from '../authorization/permissionCache';
import { postLoginRoute } from '../auth/utils/postLoginRoute';

const PERMISSIONS_WAIT_MS = 8000;

/**
 * Signed-in tenant user: use the cached permissions if present (instant; refreshed by permission sync
 * right after), otherwise wait for the server — capped so a slow server can't hold the splash forever.
 */
async function ensurePermissionsReady(): Promise<void> {
  const { isAuthenticated, user } = useAuthStore.getState();
  if (!isAuthenticated || !user || user.role?.trim().toLowerCase() === 'superadmin') return;
  startPermissionCache();
  if (usePermissionStore.getState().myPermissions) return;
  if (await hydratePermissionsFromCache()) return;
  await Promise.race([
    usePermissionStore.getState().fetchMyPermissions(true).catch(() => null),
    new Promise((resolve) => setTimeout(resolve, PERMISSIONS_WAIT_MS)),
  ]);
}

// ─── App state machine ────────────────────────────────────────────────────────
type AppState =
  | 'splash'          // Showing splash + running boot init
  | 'onboarding'      // First-time user onboarding flow
  | 'routing'         // Init done — waiting to navigate
  | 'no-internet'     // No internet connectivity
  | 'server-down'     // Backend unreachable
  | 'maintenance';    // Backend in maintenance mode

export default function EntryScreen() {
  const router = useRouter();
  const { isDark } = useTheme();
  const { markInteractive } = useSafeObserve();

  // Auth state (used only for final routing decision, not for session init)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);

  // App boot state machine
  const [appState, setAppState] = useState<AppState>('splash');
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);

  // Track whether init has already run (prevent double-fire in StrictMode)
  const initRanRef = useRef(false);

  useEffect(() => {
    if (appState !== 'splash' && appState !== 'routing') {
      markInteractive();
    }
  }, [appState, markInteractive]);

  // ── 1. Fetch onboarding completed flag on mount ─────────────────────────────
  useEffect(() => {
    const checkOnboardingStatus = async () => {
      if (__DEV__) {
        setOnboardingCompleted(false);
        return;
      }
      try {
        const completed = await AsyncStorage.getItem('crm_onboarding_completed');
        setOnboardingCompleted(completed === 'true');
      } catch {
        setOnboardingCompleted(false);
      }
    };
    checkOnboardingStatus();
  }, []);

  // ── 2. Run app init pipeline during splash ─────────────────────────────────
  const runInit = useCallback(async (forceRefresh = false) => {
    setIsRetrying(false);
    setAppState('splash');

    const result: AppInitResult = await AppInitService.run(() => {
      // status updates intentionally suppressed — splash shows no text
    });

    // Short pause so user can read the last status message
    await new Promise((r) => setTimeout(r, 400));

    if (!result.hasInternet && !result.tokenFound) {
      setAppState('no-internet');
      return;
    }
    if (result.maintenance) {
      setAppState('maintenance');
      return;
    }
    if (!result.backendReachable && result.tokenFound && !isAuthenticated) {
      setAppState('server-down');
      return;
    }

    // Keep the splash until the role's permissions are ready, so the home screen / menu / bottom nav open
    // already filtered (instead of a blank screen while /profile/permissions loads).
    await ensurePermissionsReady();

    // All checks passed or clean fallback for initial onboarding/login
    setAppState('routing');
  }, [isAuthenticated]);

  useEffect(() => {
    if (initRanRef.current) return;
    initRanRef.current = true;
    runInit(false);
  }, [runInit]);

  // ── 3. Route once init finishes and onboarding flag is loaded ──────────────
  useEffect(() => {
    if (appState !== 'routing') return;
    if (onboardingCompleted === null) return;

    if (isAuthenticated) {
      router.replace(postLoginRoute(user) as any);
    } else {
      if (onboardingCompleted) {
        router.replace('/main-login');
      } else {
        setAppState('onboarding');
      }
    }
  }, [appState, onboardingCompleted, isAuthenticated, user, router]);

  // ── 4. Onboarding complete ─────────────────────────────────────────────────
  const handleOnboardingComplete = async () => {
    try {
      await AsyncStorage.setItem('crm_onboarding_completed', 'true');
    } catch {
      /* ignore */
    }
    router.replace('/main-login');
  };

  // ── 5. Retry handler (for error screens) ──────────────────────────────────
  const handleRetry = () => {
    initRanRef.current = false;
    setIsRetrying(true);
    runInit(true);
  };

  // ─── Render ────────────────────────────────────────────────────────────────

  // Splash screen (shown during init and on retry)
  if (appState === 'splash' || isRetrying) {
    return (
      <SplashView onFinish={() => { }} />
    );
  }

  // Onboarding flow
  if (appState === 'onboarding') {
    return (
      <OnboardingView
        isDark={isDark}
        onComplete={handleOnboardingComplete}
      />
    );
  }

  // ── Error screens ──────────────────────────────────────────────────────────
  if (appState === 'no-internet') {
    return (
      <ErrorScreen
        emoji="📡"
        title="No Internet Connection"
        message="Please check your Wi-Fi or mobile data and try again."
        onRetry={handleRetry}
        isDark={isDark}
      />
    );
  }

  if (appState === 'server-down') {
    return (
      <ErrorScreen
        lottieSource={require('../../assets/images/503 error service unavailable astronaut.lottie')}
        title="Server Unavailable"
        message="We couldn't reach the server. Please try again in a moment."
        onRetry={handleRetry}
        isDark={isDark}
      />
    );
  }

  if (appState === 'maintenance') {
    return (
      <MaintenanceScreen isDark={isDark} />
    );
  }

  // Intermediate routing state (very brief)
  return (
    <View style={[styles.center, { backgroundColor: isDark ? '#000000' : '#f8fafc' }]}>
      <ActivityIndicator size="large" color="#10b981" />
    </View>
  );
}

// ─── Error Screen Component ───────────────────────────────────────────────────
function ErrorScreen({
  emoji,
  lottieSource,
  title,
  message,
  onRetry,
  isDark,
}: {
  emoji?: string;
  lottieSource?: any;
  title: string;
  message: string;
  onRetry: () => void;
  isDark: boolean;
}) {
  const bg = isDark ? '#0a0a0a' : '#f8fafc';
  const textPrimary = isDark ? '#ffffff' : '#0f172a';
  const textSecondary = isDark ? '#94a3b8' : '#64748b';

  return (
    <View style={[styles.center, { backgroundColor: bg }]}>
      {lottieSource ? (
        <LottieView
          source={lottieSource}
          autoPlay
          loop
          style={styles.lottieAnimation}
        />
      ) : (
        <Text style={styles.errorEmoji}>{emoji}</Text>
      )}
      <Text style={[styles.errorTitle, { color: textPrimary }]}>{title}</Text>
      <Text style={[styles.errorMessage, { color: textSecondary }]}>{message}</Text>
      <TouchableOpacity style={styles.retryButton} onPress={onRetry} activeOpacity={0.8}>
        <Text style={styles.retryText}>Try Again</Text>
      </TouchableOpacity>
    </View>
  );
}

// ─── Maintenance Screen Component ─────────────────────────────────────────────
function MaintenanceScreen({ isDark }: { isDark: boolean }) {
  const bg = isDark ? '#0a0a0a' : '#f8fafc';
  const textPrimary = isDark ? '#ffffff' : '#0f172a';
  const textSecondary = isDark ? '#94a3b8' : '#64748b';

  return (
    <View style={[styles.center, { backgroundColor: bg }]}>
      <Text style={styles.errorEmoji}>🔧</Text>
      <Text style={[styles.errorTitle, { color: textPrimary }]}>
        Under Maintenance
      </Text>
      <Text style={[styles.errorMessage, { color: textSecondary }]}>
        We're making some improvements.{'\n'}We'll be back shortly!
      </Text>
      <View style={styles.maintenanceBadge}>
        <Text style={styles.maintenanceBadgeText}>● Come back soon</Text>
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  errorEmoji: {
    fontSize: 52,
    marginBottom: 20,
  },
  lottieAnimation: {
    width: 250,
    height: 250,
    marginBottom: 20,
  },
  errorTitle: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 10,
    letterSpacing: -0.3,
  },
  errorMessage: {
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 32,
  },
  retryButton: {
    backgroundColor: '#10b981',
    paddingHorizontal: 32,
    paddingVertical: 13,
    borderRadius: 12,
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  retryText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  maintenanceBadge: {
    backgroundColor: 'rgba(234, 179, 8, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.3)',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  maintenanceBadgeText: {
    color: '#eab308',
    fontSize: 12,
    fontWeight: '600',
  },
});
