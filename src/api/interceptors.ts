import { InternalAxiosRequestConfig, AxiosResponse } from 'axios';
import Toast from 'react-native-toast-message';
import { axiosInstance } from './axios';
import { TokenStorage } from '../auth/storage/TokenStorage';
import { SessionStorage } from '../auth/storage/SessionStorage';
import { SecureStorage } from '../auth/storage/SecureStorage';
import { useAuthStore } from '../auth/store/authStore';
import { JwtService } from '../auth/services/JwtService';
import { isAccessTokenExpired, isAccessTokenStale, refreshAccessToken, REFRESH_URL_FRAGMENT } from '../auth/services/TokenRefresher';
import {
  getIsHandlingSessionExpiry,
  setIsHandlingSessionExpiry,
  resetSessionExpiryGuard,
} from './sessionExpiryGuard';

export { resetSessionExpiryGuard };

/**
 * Global handler for HTTP 401 Unauthorized responses.
 * Guarantees single alert, clean storage clearance, and auth state reset.
 */
export const triggerSessionExpired = async () => {
  if (getIsHandlingSessionExpiry()) {
    return;
  }
  setIsHandlingSessionExpiry(true);

  if (__DEV__) {
    console.warn('[AUTH] Session expired');
    console.log('[AUTH] Clearing session');
  }

  try {
    // 1. Clear stored credentials and session data
    await TokenStorage.clearTokens();
    await SessionStorage.clearUserSession();
    await SecureStorage.removeItem('crm_original_admin_token');
    await SecureStorage.removeItem('crm_is_impersonating');
    await SecureStorage.removeItem('crm_impersonated_username');

    // 2. Clear Zustand auth store state (AuthGuardLayout in _layout.tsx will navigate to login)
    useAuthStore.getState().handleSessionExpired();

    if (__DEV__) {
      console.log('[AUTH] Redirecting to login');
    }

    // 3. Show ONE single user-friendly notification
    Toast.show({
      type: 'error',
      text1: 'Session Expired',
      text2: 'Your session has expired. Please log in again.',
    });
  } catch (err) {
    console.error('[AUTH] Error during session expiry cleanup:', err);
  }
};

let areInterceptorsRegistered = false;

export const setupInterceptors = () => {
  if (areInterceptorsRegistered) {
    return;
  }
  areInterceptorsRegistered = true;

  // Request Interceptor: Attach bearer token
  axiosInstance.interceptors.request.use(
    async (config: InternalAxiosRequestConfig) => {
      if (config.explicitAuth) return config;
      let token = await TokenStorage.getAccessToken();

      const url = config.url || '';
      const isAuthEndpoint = (
        url.includes('/api/v1/auth/login') ||
        url.includes('/api/v1/auth/login-workspace') ||
        url.includes('/account/forgotpassword') ||
        url.includes('/account/resetpasswordwithtoken') ||
        url.includes('/account/resetpassword')
      );

      // Renew the 8-hour access token just before it expires, so a long-lived ("Remember me") session
      // never hits a 401 in the first place.
      if (token && !isAuthEndpoint && !url.includes(REFRESH_URL_FRAGMENT) && isAccessTokenStale(token)) {
        const outcome = await refreshAccessToken();
        if (outcome === 'ok') {
          token = await TokenStorage.getAccessToken();
        } else if (outcome === 'rejected' && isAccessTokenExpired(token) && useAuthStore.getState().isAuthenticated) {
          await triggerSessionExpired();
          return Promise.reject(new Error('Session expired'));
        }
      }

      if (token && !isAuthEndpoint) {
        config.headers = config.headers || {};
        if (config.headers.set) {
          config.headers.set('Authorization', `Bearer ${token}`);
        } else {
          (config.headers as any)['Authorization'] = `Bearer ${token}`;
        }

        // Attach tenant identification headers for company requests
        const currentUser = useAuthStore.getState().user;
        let tenantId = currentUser?.tenantId;
        let subdomain = currentUser?.subdomain;

        if (!tenantId && token) {
          const claims = JwtService.decodeToken(token) as any;
          if (claims) {
            const rawTenantId = claims.TenantId || claims.tenantId;
            if (rawTenantId && Number(rawTenantId) > 0) {
              tenantId = Number(rawTenantId);
            }
            subdomain = subdomain || claims.Subdomain || claims.subdomain;
          }
        }

        if (currentUser && currentUser.role?.trim()?.toLowerCase() !== 'superadmin' && tenantId) {
          const tenantIdVal = String(tenantId);
          if (config.headers.set) {
            config.headers.set('X-Tenant-Id', tenantIdVal);
            if (subdomain) {
              config.headers.set('X-Tenant-Subdomain', subdomain.trim().toLowerCase());
            }
          } else {
            (config.headers as any)['X-Tenant-Id'] = tenantIdVal;
            if (subdomain) {
              (config.headers as any)['X-Tenant-Subdomain'] = subdomain.trim().toLowerCase();
            }
          }
        }
      }

      // DEV diagnostic: confirm token is present for leads requests
      if (__DEV__ && (url.includes('/api/v1/leads') || url.includes('LeadsApi'))) {
        const authHeader = (config.headers as any)?.['Authorization'];
        console.log(`[AUTH DIAGNOSE] Leads request — url: ${url} | hasToken: ${!!token} | headerSent: ${!!authHeader}`);
      }

      return config;
    },
    (error) => {
      console.error('[Axios Request Error]', error);
      return Promise.reject(error);
    }
  );

  // Response Interceptor: Handle errors (401, 403, 5xx, timeout, offline)
  axiosInstance.interceptors.response.use(
    (response: AxiosResponse) => {
      return response;
    },
    async (error: any) => {
      if (error?.config?.explicitAuth) return Promise.reject(error);
      const status = error?.response?.status;
      const url = error?.config?.url || 'unknown endpoint';

      // 1. Session Expired (401 Unauthorized) — Global handling
      if (status === 401) {
        if (__DEV__) {
          console.warn(`[API] 401 Unauthorized: ${url}`);
        }
        // The refresh call itself: refreshAccessToken() decides what its answer means
        if (String(url).includes(REFRESH_URL_FRAGMENT)) return Promise.reject(error);

        // Optional or action endpoints where 401 is an action/route/permissions issue, NOT session expiry:
        const NON_SESSION_EXPIRING_ENDPOINTS = [
          '/api/v1/notifications',
          '/leads/update-assignment',
          '/assign',
          '/AssignExecutive',
          '/Home/GetPartnerDashboardData',
          '/Home/GetPartnerSubscriptionStatus',
          '/api/v1/dashboard/partner-data',
          '/api/v1/dashboard/GetPartnerDashboardData',
          '/api/v1/usermanagement',
        ];
        const isNonExpiring = NON_SESSION_EXPIRING_ENDPOINTS.some((ep) => url.includes(ep));
        if (isNonExpiring) {
          if (__DEV__) console.log(`[AUTH] 401 on non-expiring/action endpoint — passing error to caller: ${url}`);
          return Promise.reject(error);
        }

        // Impersonation protection: never wipe session while user is actively impersonating
        const isImpersonating = useAuthStore.getState().isImpersonating;
        if (isImpersonating) {
          if (__DEV__) console.warn(`[AUTH] 401 received while impersonating on ${url} — skipping session wipe.`);
          return Promise.reject(error);
        }

        const isAuthenticated = useAuthStore.getState().isAuthenticated;
        if (__DEV__) {
          console.warn(`[AUTH DIAGNOSE] Non-optional 401 — url: ${url} | isAuthenticated: ${isAuthenticated}`);
        }

        const original = error?.config;
        // Already replayed with a new token and still refused: this endpoint's own answer, not an expired session
        if (!original || original._authRetried) return Promise.reject(error);

        const replay = async () => {
          original._authRetried = true;
          const fresh = await TokenStorage.getAccessToken();
          if (original.headers?.set) original.headers.set('Authorization', `Bearer ${fresh}`);
          else original.headers = { ...(original.headers || {}), Authorization: `Bearer ${fresh}` };
          return axiosInstance(original);
        };

        // Another request renewed the token while this one was on its way: just send it again
        const currentToken = await TokenStorage.getAccessToken();
        const sentWith = String(original.headers?.Authorization || '').replace(/^Bearer /, '');
        if (currentToken && sentWith && sentWith !== currentToken) return replay();

        // Server refused the access token (expired, or issued before a server change) → renew it once with the
        // refresh token and replay the request.
        const hasRefreshToken = !!(await TokenStorage.getRefreshToken());
        const outcome = hasRefreshToken ? await refreshAccessToken() : 'unavailable';
        if (outcome === 'ok') return replay();

        // Only a refused refresh token, or an expired token with nothing to renew it, ends the session.
        // Couldn't reach the server → keep the user signed in and let the caller retry later.
        if (outcome === 'rejected' || (!hasRefreshToken && isAccessTokenExpired(currentToken))) {
          error.sessionEnded = true;
          if (isAuthenticated) await triggerSessionExpired();
        }
        return Promise.reject(error);
      }

      // 1b. Web lead-inactivity guard: the agent owes a reason for an idle lead → open the global prompt
      if (status === 409 && error?.response?.data?.reasonRequired) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          require('../store/inactivityReasonStore').useInactivityReasonStore.getState().open(error.response.data);
        } catch {
          /* ignore */
        }
        return Promise.reject(error);
      }

      // 2. Forbidden (403) — Log only, DO NOT log out user
      if (status === 403) {
        if (__DEV__) {
          console.warn(`[API] 403 Forbidden: ${url}`);
        }
        // The server refused for lack of a web permission → reload permissions now, so the menu hides
        // the link immediately (required lazily to avoid an import cycle with the auth/permission stores)
        if (!String(url).includes('/profile/permissions')) {
          try {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            require('../authorization/permissionSync').syncPermissionsNow(true);
          } catch {
            /* ignore */
          }
        }
        return Promise.reject(error);
      }

      // 3. Server Errors (500, 502, 503, 504)
      if (status && status >= 500) {
        if (__DEV__) {
          console.error(`[API] ${status} Server Error: ${url}`);
        }
        if (status >= 502 && status <= 504) {
          Toast.show({
            type: 'error',
            text1: 'Server Unavailable',
            text2: 'The backend server is under maintenance. Please try again later.',
          });
        }
        return Promise.reject(error);
      }

      // 4. Timeout Error
      if (error?.code === 'ECONNABORTED' || (error?.message && error.message.toLowerCase().includes('timeout'))) {
        if (__DEV__) {
          console.warn(`[API] Request Timeout: ${url}`);
        }
        Toast.show({
          type: 'error',
          text1: 'Request Timeout',
          text2: 'The request took too long. Please check your connection speed.',
        });
        return Promise.reject(error);
      }

      // 5. Network Offline / DNS Failure
      if (error?.message === 'Network Error' || (!error?.response && error?.code === 'ERR_NETWORK')) {
        if (__DEV__) {
          console.warn(`[API] Network Error: ${url}`);
        }
        // Network state is handled by NetworkProvider banner, no session logout triggered
        return Promise.reject(error);
      }

      return Promise.reject(error);
    }
  );
};
