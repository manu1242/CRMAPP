import { TokenStorage } from '../storage/TokenStorage';
import { SessionStorage } from '../storage/SessionStorage';
import { isAccessTokenExpired, isAccessTokenStale, refreshAccessToken } from './TokenRefresher';
import { User } from '../models/User';
import { profileApi } from '../api/profile.api';
import { setTenantSubdomain, clearTenantContext } from '../../api/remoteConfig';

const isSuperAdminUser = (user?: User | null) =>
  user?.role?.trim()?.toLowerCase() === 'superadmin' || user?.tenantId === 0;

const applyTenantOf = (user: User) => {
  if (isSuperAdminUser(user)) setTenantSubdomain(null);
  else if (user.subdomain) setTenantSubdomain(user.subdomain);
};

const endSession = async (): Promise<null> => {
  clearTenantContext();
  await TokenStorage.clearTokens();
  await SessionStorage.clearUserSession();
  return null;
};

export const SessionService = {
  /**
   * Restores the session at start-up. Only a clear answer from the server ends it (refresh token refused, or
   * the account is gone). Offline, timeouts, 5xx and 403 keep the user signed in with the saved profile.
   */
  initializeSession: async (): Promise<User | null> => {
    let cachedUser: User | null = null;
    try {
      let accessToken = await TokenStorage.getAccessToken();
      if (!accessToken && !(await TokenStorage.getRefreshToken())) {
        clearTenantContext();
        return null;
      }

      cachedUser = await SessionStorage.getUserSession();
      if (cachedUser) applyTenantOf(cachedUser);

      // The access token only lives 8 hours — renew it with the refresh token instead of signing out.
      if (isAccessTokenStale(accessToken)) {
        const outcome = await refreshAccessToken();
        if (outcome === 'ok') {
          accessToken = await TokenStorage.getAccessToken();
        } else if (isAccessTokenExpired(accessToken)) {
          const canRenewLater = outcome === 'unavailable' && Boolean(await TokenStorage.getRefreshToken());
          if (!canRenewLater) return await endSession();
          // Offline / server down: stay signed in; the next API call refreshes the token.
          console.warn('[AUTH] Session could not be renewed at start-up; using the saved profile');
          return cachedUser;
        }
      }

      try {
        // The profile call goes through the API interceptor, which renews a refused access token and replays
        // the request once, so `sessionEnded` on a 401 means the refresh token was refused as well.
        let freshUser = await profileApi.getCurrentProfile();
        if (isSuperAdminUser(cachedUser)) {
          freshUser = { ...freshUser, role: 'SuperAdmin', tenantId: 0, tenantName: 'Master', subdomain: '' };
        }
        await SessionStorage.saveUserSession(freshUser);
        applyTenantOf(freshUser);
        return freshUser;
      } catch (serverError: any) {
        const status = serverError?.response?.status;
        const body = serverError?.response?.data;
        const accountGone = status === 404 && body && typeof body === 'object' && body.success === false;
        const refused = status === 401 && (serverError.sessionEnded || !(await TokenStorage.getRefreshToken()));
        if (accountGone || refused) {
          console.warn('[AUTH] The server ended this session:', status);
          return await endSession();
        }
        console.warn('[AUTH] Profile unavailable at start-up; using the saved profile:', status ?? serverError?.message);
        return cachedUser;
      }
    } catch (error: any) {
      // A storage or parsing problem on the phone says nothing about the session: keep the tokens
      console.error('[AUTH] Session initialization failed:', error?.message);
      return cachedUser;
    }
  },

  syncSession: async (): Promise<User | null> => {
    try {
      const cachedUser = await SessionStorage.getUserSession();
      let user = await profileApi.getCurrentProfile();
      if (isSuperAdminUser(cachedUser)) {
        user = { ...user, role: 'SuperAdmin', tenantId: 0, tenantName: 'Master', subdomain: '' };
      }
      await SessionStorage.saveUserSession(user);
      applyTenantOf(user);
      return user;
    } catch (error: any) {
      if (__DEV__) {
        console.error('[AUTH] Failed to sync session profile:', error?.message);
      }
      return null;
    }
  },
};
