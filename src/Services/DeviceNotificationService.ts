import { Platform, AppState, AppStateStatus, Linking } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NotificationService } from './NotificationService';
import { TokenStorage } from '../auth/storage/TokenStorage';
import { SecureStorage } from '../auth/storage/SecureStorage';
import { navigateToNotification } from '../utils/notificationNavigator';
import { NotificationPayload } from '../utils/notificationTarget';

const CACHED_PUSH_TOKEN_KEY = 'crm_cached_expo_push_token';
const CACHED_NATIVE_TOKEN_KEY = 'crm_cached_native_push_token';
const REGISTRATION_KEY = 'crm_push_registration';
const EAS_PROJECT_ID = '77acddcb-ef08-4cb4-8559-6a9b7b986d36';

// Minimum interval (ms) between token re-registration attempts on foreground resume.
// Prevents spamming the backend if the user rapidly switches apps.
const TOKEN_REREGISTER_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

/** Waits between attempts when the phone couldn't be registered (no signal, server restarting). */
const RETRY_DELAYS_MS = [10 * 1000, 60 * 1000, 5 * 60 * 1000];

const isExpoToken = (token?: string | null): token is string => /^Expo(nent)?PushToken\[.+\]$/.test(token || '');

// Safe dynamic accessor for expo-notifications
let NotificationsModule: typeof import('expo-notifications') | null = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  NotificationsModule = require('expo-notifications');
} catch (err: any) {
  console.log('[Notifications] expo-notifications native module not available:', err?.message);
}

// ---------------------------------------------------------------------------
// A6 Fix: Set notification handler at module load time.
// Priority fallback `?? 5` ensures IMPORTANCE_HIGH even in Expo Go where
// AndroidNotificationPriority may be undefined.
// Foreground handler covers both Android heads-up banners and iOS alert banners.
// ---------------------------------------------------------------------------
if (NotificationsModule && NotificationsModule.setNotificationHandler) {
  try {
    NotificationsModule.setNotificationHandler({
      handleNotification: async () => ({
        // Android: show as heads-up banner even when app is in foreground
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        // iOS: play sound + update badge in foreground
        shouldPlaySound: true,
        shouldSetBadge: true,
        // A6 Fix: numeric fallback for Expo Go / simulators
        priority: NotificationsModule?.AndroidNotificationPriority?.MAX ?? 5,
      }),
    });
  } catch (err) {
    console.log('[Notifications] Could not set foreground notification handler:', err);
  }
}

export interface LocalNotificationPayload {
  title: string;
  body: string;
  /** iOS: second bold line under the title. Android ignores it. */
  subtitle?: string;
  data?: Record<string, any>;
  sound?: boolean;
}

/**
 * Android fixes a channel's importance the first time it is created: later setNotificationChannelAsync calls
 * cannot raise it. Phones that got "default" from an older build (or where it was lowered) never showed
 * heads-up / lock-screen alerts. A new versioned id gets a fresh HIGH channel on every phone — the same
 * approach as the WorkSphere app ("worksphere-notifications-v2"). The server sends this id
 * (CRM_Mahi ExpoPushNotificationService.DefaultChannelId) — keep both in step.
 */
const DEFAULT_CHANNEL_ID = 'crm-alerts-v2';
const FOLLOWUP_CHANNEL_ID = 'crm-followups-v2';
/** Pushes from a server that still names the old channel land here; also Android 13's permission prompt needs a channel. */
const LEGACY_CHANNEL_ID = 'default';

/**
 * Android picks the channel from the TRIGGER (`{ channelId }` = deliver now on that channel).
 * `trigger: null` sends the notification to Expo's generic "Miscellaneous" fallback channel instead,
 * which ignores our lock-screen / vibration / sound settings. iOS has no channels: `null` = deliver now.
 */
function immediateTrigger(channelId: string): any {
  return Platform.OS === 'android' ? { channelId } : null;
}

// Channels must exist before a local notification is posted to them; create once, lazily.
let channelsPromise: Promise<void> | null = null;
function ensureAndroidChannels(): Promise<void> {
  if (Platform.OS !== 'android' || !NotificationsModule?.setNotificationChannelAsync) return Promise.resolve();
  if (!channelsPromise) {
    const N = NotificationsModule;
    const legacy = N.setNotificationChannelAsync(LEGACY_CHANNEL_ID, {
      name: 'General Notifications (older)',
      importance: N.AndroidImportance?.HIGH ?? 4,
      sound: 'default',
      enableVibrate: true,
      lockscreenVisibility: N.AndroidNotificationVisibility?.PUBLIC ?? 1,
    });
    channelsPromise = Promise.all([
      legacy,
      N.setNotificationChannelAsync(DEFAULT_CHANNEL_ID, {
        name: 'CRM Alerts',
        description: 'CRM updates, lead assignments, task reminders, and finance alerts',
        // HIGH importance → heads-up banner, sound, tray + lock screen.
        // NOTE: Android locks channel settings after first creation — to change them, bump the id (…-v3).
        importance: N.AndroidImportance?.HIGH ?? 4,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#10b981',
        sound: 'default',
        enableVibrate: true,
        showBadge: true,
        // PUBLIC → notification content visible on lock screen without unlocking
        lockscreenVisibility: N.AndroidNotificationVisibility?.PUBLIC ?? 1,
        audioAttributes: {
          usage: N.AndroidAudioUsage?.NOTIFICATION ?? 5,
          contentType: N.AndroidAudioContentType?.SONIFICATION ?? 4,
        },
      }),
      N.setNotificationChannelAsync(FOLLOWUP_CHANNEL_ID, {
        name: 'Follow-Up Reminders',
        description: 'Scheduled follow-up and overdue task reminders',
        importance: N.AndroidImportance?.MAX ?? 5,
        vibrationPattern: [0, 500, 300, 500],
        lightColor: '#f59e0b',
        sound: 'default',
        enableVibrate: true,
        showBadge: true,
        lockscreenVisibility: N.AndroidNotificationVisibility?.PUBLIC ?? 1,
      }),
    ])
      .then(() => undefined)
      .catch((err) => {
        channelsPromise = null; // retry next time
        console.warn('[Notifications] Could not create Android channels:', err?.message);
      });
  }
  return channelsPromise;
}

// ---------------------------------------------------------------------------
// Tap navigation is held until the app can actually show the screen:
// on a cold start the splash/index screen and the auth guard both `replace()` the route
// after boot, which would wipe an early push. Same when the user is signed out.
// ---------------------------------------------------------------------------
let navigationReady = false;
let navRouter: any = null;
let pendingTap: NotificationPayload | null = null;
let onTappedCallback: (() => void) | undefined;

function markTappedNotificationRead(data: Record<string, any>): void {
  const notificationId = Number(data.notificationId) || undefined;
  const relatedEntityId = Number(data.entityId ?? data.relatedEntityId) || undefined;
  if (!notificationId && !relatedEntityId) return;
  NotificationService.markReadFromPush({
    notificationId,
    type: data.type || undefined,
    relatedEntityId: notificationId ? undefined : relatedEntityId,
    relatedEntityType: data.relatedEntityType || data.entityType || undefined,
  })
    .then(() => onTappedCallback?.())
    .catch((e: any) => console.warn('[Notifications] mark-read failed:', e?.message));
}

function openTapped(data: NotificationPayload): void {
  markTappedNotificationRead(data);
  navigateToNotification(data, navRouter, { fallback: '/admin/AdminNotification' }).catch((err: any) => {
    console.warn('[Notifications] Could not open the tapped notification:', err?.message);
  });
}

const handledResponseIds = new Set<string>();

// ---------------------------------------------------------------------------
// Registration of this phone with the CRM server.
//   expoToken   — sent as `token`, delivered through the Expo Push service (iOS + Android)
//   nativeToken — sent as `deviceToken`, Android only, delivered through Firebase
// The two are never mixed: Firebase refuses Expo tokens and Expo refuses Firebase tokens.
// ---------------------------------------------------------------------------
let expoToken: string | null = null;
let nativeToken: string | null = null;
let lastTokenRegistrationTime = 0;
let registering: Promise<string | null> | null = null;
let releasing: Promise<void> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryCount = 0;
let tokenSubscription: { remove: () => void } | null = null;

function cancelRetry(): void {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
}

function scheduleRetry(): void {
  if (retryTimer || retryCount >= RETRY_DELAYS_MS.length) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    DeviceNotificationService.init().catch(() => {});
  }, RETRY_DELAYS_MS[retryCount++]);
}

/** Firebase / Apple can replace the token while the app runs; the old one stops working at that moment. */
function listenForTokenChanges(): void {
  if (tokenSubscription || !NotificationsModule?.addPushTokenListener) return;
  tokenSubscription = NotificationsModule.addPushTokenListener((token) => {
    // Also fires for the token this app just asked for, so only a different one counts
    if (registering || typeof token?.data !== 'string' || !nativeToken || token.data === nativeToken) return;
    console.log('[Notifications] The push token changed; registering the new one');
    nativeToken = null;
    DeviceNotificationService.init().catch(() => {});
  });
}

async function readCachedTokens(): Promise<{ expo: string | null; native: string | null }> {
  const cached = await AsyncStorage.getItem(CACHED_PUSH_TOKEN_KEY);
  return {
    // Older app versions could store a Firebase token under this key
    expo: expoToken ?? (isExpoToken(cached) ? cached : null),
    native: nativeToken ?? (await AsyncStorage.getItem(CACHED_NATIVE_TOKEN_KEY)),
  };
}

export type PushPermission = 'granted' | 'denied' | 'undetermined' | 'unavailable';

export interface PushDeviceStatus {
  permission: PushPermission;
  /** false once the system no longer shows the Allow dialog: only the phone's settings can turn it on. */
  canAskAgain: boolean;
  /** Android channels and whether the user has silenced them; empty on iOS. */
  channels: { id: string; name: string; enabled: boolean }[];
  hasExpoToken: boolean;
  hasNativeToken: boolean;
  lastRegisteredAt: string | null;
}

// ---------------------------------------------------------------------------
// AppState foreground listener so the token is always re-validated
// when the user brings the app back to the front. Covered for both platforms:
//   - Android: app resumed from background / task switcher
//   - iOS: app resumed from background (foreground via home button / switcher)
// ---------------------------------------------------------------------------
let _appStateSubscription: ReturnType<typeof AppState.addEventListener> | null = null;

function attachAppStateForegroundListener(): void {
  if (_appStateSubscription) return; // already attached
  _appStateSubscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
    if (nextState === 'active') {
      const now = Date.now();
      if (now - lastTokenRegistrationTime > TOKEN_REREGISTER_INTERVAL_MS) {
        DeviceNotificationService.init().catch((err) => {
          console.warn('[Notifications] Foreground re-registration failed:', err?.message);
        });
      }
    }
  });
}

export const DeviceNotificationService = {
  /**
   * Registers this phone for the signed-in user: channels (Android), permission, tokens, then the CRM server.
   * Does nothing while signed out (the server needs to know whose phone this is) or while impersonating
   * (the phone would start receiving the impersonated user's alerts). Concurrent calls share one run.
   */
  init: (): Promise<string | null> => {
    if (!registering) {
      registering = DeviceNotificationService._register().finally(() => {
        registering = null;
      });
    }
    return registering;
  },

  _register: async (): Promise<string | null> => {
    if (!NotificationsModule) {
      console.log('[Notifications] Skipping push initialization (module unavailable)');
      return null;
    }
    // A sign-out may still be taking the previous user off this phone
    if (releasing) await releasing.catch(() => {});
    if (!(await TokenStorage.getAccessToken())) return null;
    if ((await SecureStorage.getItem('crm_is_impersonating')) === 'true') return null;
    const epoch = TokenStorage.getSessionEpoch();
    const signedOut = () => epoch !== TokenStorage.getSessionEpoch();

    try {
      attachAppStateForegroundListener();
      listenForTokenChanges();
      // Android 13+ shows its permission dialog only after a channel exists
      await ensureAndroidChannels();

      const existing = await NotificationsModule.getPermissionsAsync();
      let status = existing.status;
      // iOS "provisional" only delivers quietly to Notification Center — ask for the real permission
      const PROVISIONAL = NotificationsModule.IosAuthorizationStatus?.PROVISIONAL ?? 3;
      const isIosProvisional = Platform.OS === 'ios' && existing.ios?.status === PROVISIONAL;
      if ((status !== 'granted' && existing.canAskAgain) || isIosProvisional) {
        ({ status } = await NotificationsModule.requestPermissionsAsync({
          ios: { allowAlert: true, allowBadge: true, allowSound: true },
        }));
      }
      if (status !== 'granted') {
        console.log(`[Notifications] Permission ${status}; checked again when the app is reopened`);
        return null;
      }

      let native: string | null = null;
      if (Platform.OS === 'android') {
        try {
          const deviceToken = await NotificationsModule.getDevicePushTokenAsync();
          native = typeof deviceToken?.data === 'string' ? deviceToken.data : null;
        } catch (err: any) {
          // Usually: google-services.json missing from the build ("Default FirebaseApp is not initialized")
          console.warn('[Notifications] Firebase token unavailable:', err?.message);
        }
      }

      const projectId =
        Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId ?? EAS_PROJECT_ID;
      let expo: string | null = null;
      try {
        const token = (await NotificationsModule.getExpoPushTokenAsync({ projectId })).data;
        expo = isExpoToken(token) ? token : null;
      } catch (err: any) {
        console.warn('[Notifications] Expo push token unavailable:', err?.message);
      }

      if (signedOut()) return null;
      if (!expo && !native) {
        console.warn('[Notifications] No push token — check the connection, google-services.json and the EAS push credentials');
        scheduleRetry();
        return null;
      }

      expoToken = expo;
      nativeToken = native;
      if (expo) await AsyncStorage.setItem(CACHED_PUSH_TOKEN_KEY, expo);
      else await AsyncStorage.removeItem(CACHED_PUSH_TOKEN_KEY);
      if (native) await AsyncStorage.setItem(CACHED_NATIVE_TOKEN_KEY, native);

      const platform = Platform.OS === 'ios' ? 'iOS' : 'Android';
      try {
        await NotificationService.saveDeviceToken(expo ?? '', platform, native);
        if (signedOut()) return null;
        lastTokenRegistrationTime = Date.now();
        cancelRetry();
        if (expo) retryCount = 0;
        await AsyncStorage.setItem(REGISTRATION_KEY, new Date(lastTokenRegistrationTime).toISOString());
        console.log(`[Notifications] ${platform} registered: expo=${expo ? 'yes' : 'no'}, firebase=${native ? 'yes' : 'no'}`);
        // One of the two is missing: try again later so the backup route exists as well
        if (!expo) scheduleRetry();
      } catch (err: any) {
        const code = err?.response?.status;
        console.warn('[Notifications] The server did not register this phone:', code ?? err?.message);
        if (!code || code >= 500 || code === 429) scheduleRetry();
      }
      return expo;
    } catch (err: any) {
      console.warn('[Notifications] Initialization error:', err?.message);
      return null;
    }
  },

  /**
   * Sign-out: takes this phone off the ended session's user. `send` posts with that session's own token.
   * If the server can't be told (offline, session already invalid), the phone gives up its push token
   * instead, so the signed-out user's alerts can't appear on it; the next sign-in gets a new one.
   */
  releaseDevice: (
    send: ((expo: string | null, native: string | null) => Promise<{ success: boolean }>) | null
  ): Promise<void> => {
    const run = async () => {
      const { expo, native } = await readCachedTokens();
      expoToken = null;
      nativeToken = null;
      lastTokenRegistrationTime = 0;
      retryCount = 0;
      cancelRetry();
      await AsyncStorage.multiRemove([CACHED_PUSH_TOKEN_KEY, CACHED_NATIVE_TOKEN_KEY, REGISTRATION_KEY]).catch(() => {});
      if (!expo && !native) return;
      try {
        if (!send) throw new Error('no session to sign out with');
        await send(expo, native);
        console.log('[Notifications] This phone was unregistered');
      } catch (err: any) {
        console.warn('[Notifications] Server not told about sign-out; dropping the push token:', err?.response?.status ?? err?.message);
        await NotificationsModule?.unregisterForNotificationsAsync?.().catch(() => {});
      }
    };
    const current = run().finally(() => {
      if (releasing === current) releasing = null;
    });
    releasing = current;
    return current;
  },

  /** What this phone itself knows about its notification set-up. Contains no token. */
  getDeviceStatus: async (): Promise<PushDeviceStatus> => {
    const { expo, native } = await readCachedTokens();
    const status: PushDeviceStatus = {
      permission: 'unavailable',
      canAskAgain: false,
      channels: [],
      hasExpoToken: Boolean(expo),
      hasNativeToken: Boolean(native),
      lastRegisteredAt: await AsyncStorage.getItem(REGISTRATION_KEY),
    };
    if (!NotificationsModule) return status;
    const permission = await NotificationsModule.getPermissionsAsync();
    status.permission = permission.status as PushPermission;
    status.canAskAgain = permission.canAskAgain;
    if (Platform.OS === 'android') {
      await ensureAndroidChannels();
      const none = NotificationsModule.AndroidImportance?.NONE ?? 0;
      for (const id of [DEFAULT_CHANNEL_ID, FOLLOWUP_CHANNEL_ID]) {
        const channel = await NotificationsModule.getNotificationChannelAsync(id);
        if (channel) status.channels.push({ id, name: channel.name ?? id, enabled: channel.importance > none });
      }
    }
    return status;
  },

  /** This phone's tokens, only for asking the server whether it knows them. Never show or log these. */
  getTokensForDiagnostics: readCachedTokens,

  /** The phone's own notification settings page for this app. */
  openSystemSettings: async (): Promise<void> => {
    const androidPackage = Constants?.expoConfig?.android?.package;
    if (Platform.OS === 'android' && androidPackage) {
      try {
        await Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [
          { key: 'android.provider.extra.APP_PACKAGE', value: androidPackage },
        ]);
        return;
      } catch { /* some phones don't offer that page */ }
    }
    await Linking.openSettings();
  },

  /**
   * A1 Fix: Schedules an IMMEDIATE local notification that appears in the
   * system notification tray and on the lock screen.
   *
   * Platform behaviour:
   *   • Android: Heads-up banner (foreground), notification panel + lock screen (background/killed)
   *   • iOS: Alert banner (foreground if shouldShowBanner=true), lock screen, notification centre
   *
   * The critical fix here is `trigger: null` — this schedules the notification for
   * immediate delivery. The previous `trigger: { channelId: 'default' }` was not a
   * valid trigger object and caused notifications to be silently dropped on Android.
   * On iOS, `channelId` is ignored anyway (iOS uses categories, not channels).
   */
  triggerSystemNotification: async ({
    title,
    body,
    subtitle,
    data = {},
    sound = true,
  }: LocalNotificationPayload): Promise<string | null> => {
    if (!NotificationsModule || !NotificationsModule.scheduleNotificationAsync) {
      return null;
    }

    try {
      await ensureAndroidChannels();
      const notificationId = await NotificationsModule.scheduleNotificationAsync({
        content: {
          title,
          body,
          data,
          sound: sound ? 'default' : undefined,
          // A6 Fix: numeric fallback `?? 5` for Expo Go / simulators where
          // AndroidNotificationPriority enum may be undefined at runtime.
          priority: NotificationsModule.AndroidNotificationPriority?.MAX ?? 5,
          // Android only — vibration pattern; ignored on iOS
          vibrate: [0, 250, 250, 250],
          // iOS only — subtitle line below title in the notification
          ...(subtitle ? { subtitle } : {}),
          // Auto-dismiss on Android tap; iOS always auto-dismisses
          autoDismiss: true,
          sticky: false,
        },
        // Deliver now — on Android via the app's HIGH-importance "default" channel
        // (lock screen PUBLIC, heads-up, sound). See immediateTrigger().
        trigger: immediateTrigger(DEFAULT_CHANNEL_ID),
      });
      return notificationId;
    } catch (err: any) {
      console.warn('[Notifications] Failed to schedule notification:', err?.message);
      return null;
    }
  },

  /**
   * Schedules an immediate local notification on the follow-up reminders channel.
   * Identical to triggerSystemNotification but routes to the high-vibration channel.
   * Android only — on iOS falls back to default sound/banner behaviour.
   */
  triggerFollowUpNotification: async ({
    title,
    body,
    subtitle,
    data = {},
  }: LocalNotificationPayload): Promise<string | null> => {
    if (!NotificationsModule || !NotificationsModule.scheduleNotificationAsync) {
      return null;
    }

    try {
      await ensureAndroidChannels();
      const notificationId = await NotificationsModule.scheduleNotificationAsync({
        content: {
          title,
          body,
          data,
          sound: 'default',
          priority: NotificationsModule.AndroidNotificationPriority?.MAX ?? 5,
          vibrate: [0, 500, 300, 500],
          ...(subtitle ? { subtitle } : {}),
          autoDismiss: true,
          sticky: false,
        },
        trigger: immediateTrigger(FOLLOWUP_CHANNEL_ID),
      });
      return notificationId;
    } catch (err: any) {
      console.warn('[Notifications] Failed to schedule follow-up notification:', err?.message);
      return null;
    }
  },

  /**
   * A2 Fix: Deduplication-aware system notification dispatcher.
   *
   * When a push notification arrives in the foreground AND the in-app UI
   * would show it simultaneously (via polling / query invalidation), there
   * is a risk of showing the same notification twice. This method tracks
   * recently shown notification IDs and suppresses duplicates within a 5-second
   * window, preventing double-banners on both Android and iOS.
   */
  _shownNotificationIds: new Set<string>(),
  triggerDedupedSystemNotification: async (
    payload: LocalNotificationPayload & { dedupeKey?: string }
  ): Promise<string | null> => {
    const key = payload.dedupeKey ?? `${payload.title}::${payload.body}`;
    if (DeviceNotificationService._shownNotificationIds.has(key)) {
      console.log('[Notifications] Duplicate suppressed');
      return null;
    }
    DeviceNotificationService._shownNotificationIds.add(key);
    // Auto-clear dedupe key after 5 seconds
    setTimeout(() => {
      DeviceNotificationService._shownNotificationIds.delete(key);
    }, 5000);
    return DeviceNotificationService.triggerSystemNotification(payload);
  },

  /**
   * Sets up all notification event listeners for the app lifecycle:
   *   1. Cold-start (killed-app) tap → navigate after app boots (Android + iOS)
   *   2. Foreground/background tap → navigate immediately (Android + iOS)
   *   3. Foreground notification received → update badge/cache (Android + iOS)
   *
   * Must be called once inside InnerLayout (after auth tree is mounted).
   * Returns a cleanup { remove() } handle for useEffect return.
   */
  setupNotificationResponseHandler: (
    router: any,
    onForegroundReceive?: (notification: any) => void,
    onTapped?: () => void
  ) => {
    navRouter = router;
    onTappedCallback = onTapped;
    if (!NotificationsModule) {
      return { remove: () => {} };
    }

    const handleResponse = (response: any) => {
      if (!response || !response.notification) return;

      const identifier = response.notification.request?.identifier || '';

      // Each notification opens at most once — the cold-start lookup and the live listener can both report
      // the same tap.
      if (identifier && handledResponseIds.has(identifier)) return;
      if (identifier) handledResponseIds.add(identifier);

      // Don't let the OS replay this response on the next app launch
      try {
        NotificationsModule?.clearLastNotificationResponse?.();
      } catch { /* older SDKs */ }

      const data: NotificationPayload = response.notification.request?.content?.data || {};
      console.log('[Notifications] Tap | type:', data.type, '| notification:', data.notificationId);

      if (navigationReady) {
        openTapped(data);
      } else {
        // Cold start / signed out: open it once the user lands inside the app (see setNavigationReady)
        pendingTap = data;
      }
    };

    // ── 1. Cold-start: app was completely killed, user tapped a notification ─
    // Works on both iOS and Android. The OS holds the last response in memory.
    // The route is queued until setNavigationReady(true) (splash + auth redirects done).
    if (NotificationsModule.getLastNotificationResponseAsync) {
      NotificationsModule.getLastNotificationResponseAsync()
        .then((response) => {
          if (response) {
            console.log('[Notifications] Cold-start notification detected (app launched from a tap)');
            handleResponse(response);
          }
        })
        .catch((err) => {
          console.log('[Notifications] Error checking cold-start notification:', err);
        });
    }

    // ── 2. Foreground / background tap listener ───────────────────────────────
    // Fires when user taps a notification while app is in foreground or background.
    // Works on Android and iOS.
    let responseSubscription: any = null;
    if (NotificationsModule.addNotificationResponseReceivedListener) {
      responseSubscription = NotificationsModule.addNotificationResponseReceivedListener(handleResponse);
    }

    // ── 3. Foreground notification received listener ──────────────────────────
    // Fires when a push notification arrives while the app is in the foreground.
    // Used to invalidate TanStack Query cache for real-time badge/list updates.
    // Works on Android and iOS.
    let receiveSubscription: any = null;
    if (onForegroundReceive && NotificationsModule.addNotificationReceivedListener) {
      receiveSubscription = NotificationsModule.addNotificationReceivedListener((n: any) => {
        // The handler above already shows the banner — only refresh in-app data here (no second notification)
        onForegroundReceive(n);
      });
    }

    return {
      remove: () => {
        if (responseSubscription?.remove) responseSubscription.remove();
        if (receiveSubscription?.remove) receiveSubscription.remove();
      },
    };
  },

  /**
   * Call with `true` once a signed-in user is on an in-app (/admin or /superadmin) screen — i.e. after the
   * splash screen and auth guard have finished their redirects — and `false` otherwise.
   * A notification tapped before that (cold start, or while signed out) opens at this point.
   */
  setNavigationReady: (ready: boolean): void => {
    navigationReady = ready;
    if (!ready || !pendingTap) return;
    // Let the redirect that just landed finish mounting before stacking the target on top
    setTimeout(() => {
      if (!navigationReady || !pendingTap) return; // signed out, or redirected again, in between
      const data = pendingTap;
      pendingTap = null;
      openTapped(data);
    }, 300);
  },

  /** Forget a held tap (e.g. on logout, so the next user doesn't open the previous user's record). */
  clearPendingNavigation: (): void => {
    pendingTap = null;
  },
};
