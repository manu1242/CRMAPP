import { AppState, AppStateStatus } from 'react-native';
import Toast from 'react-native-toast-message';
import { PermissionService } from './services/PermissionService';
import { permissionApi } from './api/permission.api';
import { usePermissionStore } from './store/permissionStore';
import { useAuthStore } from '../auth/store/authStore';
import { refreshAccessToken } from '../auth/services/TokenRefresher';
import { queryClient } from '../api/queryClient';
import { onlineManager } from '@tanstack/react-query';

/**
 * Keeps mobile permissions in sync with the web's Role Management.
 *
 * Role Management itself is hidden on mobile, but whatever the web changes — a role's modules /
 * page permissions, a user's role, or deactivating the account — is applied here, near-instantly:
 *   • every few seconds while the app is open, a tiny "version" fingerprint is checked
 *     (GET /profile/permissions/version) and the full permissions reload only when it changed
 *   • when the app returns to the foreground and when the More menu opens
 *   • on demand via syncPermissionsNow() (e.g. pull-to-refresh)
 *
 * Silent: no loading flags, and the store only updates when something actually changed,
 * so screens don't re-render on every check.
 */
const FOREGROUND_THROTTLE_MS = 5 * 1000;
/**
 * Version check cadence while the app is in the foreground (cheap request).
 * 30s (was 10s): a 403 from any API still forces an instant sync (see interceptors), so this only bounds
 * how long a silent web-side change takes to show — while cutting battery/data use on weak networks.
 */
const POLL_INTERVAL_MS = 30 * 1000;
/** Safety net: a full sync at least this often, even if the version endpoint is unavailable */
const FULL_SYNC_MAX_AGE_MS = 3 * 60 * 1000;

let lastSyncAt = 0;
let lastFullSyncAt = 0;
let lastVersion: string | null = null;
let versionInFlight = false;
let inFlight: Promise<void> | null = null;
let appStateSub: ReturnType<typeof AppState.addEventListener> | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;

async function refreshTokenForNewRole(): Promise<boolean> {
  // Shared single-flight refresh: the server rotates refresh tokens and revokes a session that reuses one.
  return (await refreshAccessToken()) === 'ok';
}

async function runSync(): Promise<void> {
  const auth = useAuthStore.getState();
  const role = (auth.user?.role || '').toLowerCase();
  if (!auth.isAuthenticated || !auth.user || role === 'superadmin') return;

  const data = await PermissionService.getMyPermissions();
  if (!data) return;

  // Account deactivated on the web → sign out
  if (data.isActive === false) {
    Toast.show({ type: 'error', text1: 'Account deactivated', text2: 'Your account was deactivated by an administrator.' });
    await useAuthStore.getState().logout(true);
    return;
  }

  let finalData = data;

  // Role changed on the web → get a token with the new role (API calls authorize by the token's role)
  if (data.roleChanged && data.role) {
    console.log(`[PermissionSync] Role changed on web: ${data.tokenRole} → ${data.role}`);
    const refreshed = await refreshTokenForNewRole();
    if (refreshed) {
      const again = await PermissionService.getMyPermissions();
      if (again) finalData = again;
    }
    const user = useAuthStore.getState().user;
    if (user && user.role !== data.role) {
      useAuthStore.getState().setUser({ ...user, role: data.role } as any);
    }
    // Data visible to the new role may differ — refetch everything shown on screen
    queryClient.invalidateQueries();
    Toast.show({ type: 'info', text1: 'Your role was updated', text2: `You are now signed in as ${data.role}.` });
  }

  const changed = usePermissionStore.getState().applyPermissions(finalData);
  lastFullSyncAt = Date.now();
  if (changed) {
    console.log('[PermissionSync] Permissions updated from server');
    // A permission granted/revoked on the web: refetch what's on screen (data that was 403 before, or
    // data the role may no longer see)
    queryClient.invalidateQueries();
  }
  // Baseline for the cheap version polling
  const version = await permissionApi.getMyPermissionsVersion();
  if (version) lastVersion = version;
}

/**
 * Cheap check: compare the server's permission fingerprint with the last one; run a full sync only when
 * it changed (or the last full sync is old). Called every POLL_INTERVAL_MS while the app is open.
 */
export async function checkPermissionsVersion(): Promise<void> {
  const auth = useAuthStore.getState();
  const role = (auth.user?.role || '').toLowerCase();
  if (!auth.isAuthenticated || !auth.user || role === 'superadmin' || versionInFlight || inFlight) return;
  versionInFlight = true;
  try {
    const version = await permissionApi.getMyPermissionsVersion();
    const stale = Date.now() - lastFullSyncAt > FULL_SYNC_MAX_AGE_MS;
    if ((version && version !== lastVersion) || stale) {
      if (version && lastVersion && version !== lastVersion) {
        console.log('[PermissionSync] Web permissions changed — reloading');
      }
      await syncPermissionsNow(true);
      if (version) lastVersion = version;
    }
  } finally {
    versionInFlight = false;
  }
}

/** Run a sync now (deduplicated; throttled unless forced). */
export function syncPermissionsNow(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastSyncAt < FOREGROUND_THROTTLE_MS) return inFlight ?? Promise.resolve();
  if (inFlight) return inFlight;
  lastSyncAt = now;
  inFlight = runSync()
    .catch((err) => console.warn('[PermissionSync] Sync failed:', err?.message))
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** Start foreground + periodic syncing. Returns a stop function. Safe to call repeatedly. */
export function startPermissionSync(): () => void {
  stopPermissionSync();

  appStateSub = AppState.addEventListener('change', (state: AppStateStatus) => {
    if (state === 'active') {
      checkPermissionsVersion();
      startPolling();
    } else if (state === 'background') {
      // No polling in the background (battery)
      stopPolling();
    }
  });

  // NOTE: right after launch AppState.currentState can still be 'unknown'/null (Android, some iOS
  // builds). Waiting for exactly 'active' left the poll off until the app was backgrounded and reopened —
  // so web changes only showed after a re-login. Poll unless we're known to be in the background.
  if (AppState.currentState !== 'background') startPolling();
  checkPermissionsVersion();

  return stopPermissionSync;
}

function startPolling(): void {
  if (pollTimer) return;
  pollTimer = setInterval(() => {
    // Skip ticks while backgrounded (the 'change' listener restarts polling on return)
    if (AppState.currentState === 'background') return;
    // No signal → don't queue requests that will only time out
    if (!onlineManager.isOnline()) return;
    checkPermissionsVersion();
  }, POLL_INTERVAL_MS);
}

function stopPolling(): void {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

export function stopPermissionSync(): void {
  lastVersion = null;
  appStateSub?.remove();
  appStateSub = null;
  stopPolling();
}
