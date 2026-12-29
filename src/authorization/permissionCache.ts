import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePermissionStore } from './store/permissionStore';
import { useAuthStore } from '../auth/store/authStore';
import { MyPermissionsData } from './models/Permission';

/**
 * Device cache of the signed-in user's last permissions (menuAccess etc.), so the app can open straight
 * onto the right home screen / menu instead of a blank screen while /profile/permissions loads.
 * Always refreshed from the server right after (permission sync); keyed by tenant + username so one
 * user's permissions are never applied to another.
 */
const CACHE_KEY = 'crm_my_permissions_v2';
const OLD_CACHE_KEYS = ['crm_my_permissions_v1'];

type CacheEntry = { owner: string; data: MyPermissionsData; savedAt: number };

function currentOwner(): string | null {
  const user = useAuthStore.getState().user;
  if (!user?.username) return null;
  return `${user.tenantId ?? 0}:${user.username.trim().toLowerCase()}`;
}

/** Load cached permissions for the current user into the store. Returns true when applied. */
export async function hydratePermissionsFromCache(): Promise<boolean> {
  try {
    const owner = currentOwner();
    if (!owner || usePermissionStore.getState().myPermissions) return false;
    AsyncStorage.multiRemove(OLD_CACHE_KEYS).catch(() => {});
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return false;
    const entry = JSON.parse(raw) as CacheEntry;
    // Only data computed by the current server (with the web sidebar's menuAccess) is trusted
    if (entry?.owner !== owner || !entry.data || !entry.data.menuAccess) return false;
    usePermissionStore.getState().applyPermissions(entry.data);
    return true;
  } catch {
    return false;
  }
}

let started = false;

function save(data: MyPermissionsData | null): void {
  if (!data) {
    AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
    return;
  }
  const owner = currentOwner();
  if (!owner) return;
  const entry: CacheEntry = { owner, data, savedAt: Date.now() };
  AsyncStorage.setItem(CACHE_KEY, JSON.stringify(entry)).catch(() => {});
}

/** Keep the cache in step with the store: save on every change, clear on logout/reset. */
export function startPermissionCache(): void {
  if (started) return;
  started = true;
  // Permissions fetched during login (before this started) are saved too
  const current = usePermissionStore.getState().myPermissions;
  if (current) save(current);
  usePermissionStore.subscribe((state, prev) => {
    if (state.myPermissions !== prev.myPermissions) save(state.myPermissions);
  });
}
