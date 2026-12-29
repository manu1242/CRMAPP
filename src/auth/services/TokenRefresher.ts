import { authApi } from '../api/auth.api';
import { TokenStorage } from '../storage/TokenStorage';
import { SecureStorage } from '../storage/SecureStorage';
import { JwtService } from './JwtService';

/**
 * ok          — new access + refresh token saved
 * rejected    — the server refused the refresh token (expired / revoked / account inactive): sign out
 * unavailable — no refresh token, or no clear answer (offline, timeout, 5xx, 403, proxy page): keep the session
 */
export type RefreshOutcome = 'ok' | 'rejected' | 'unavailable';

export const REFRESH_URL_FRAGMENT = '/api/v1/auth/refresh';

/** Refresh a little before the 8-hour access token actually expires. */
const EARLY_REFRESH_SECONDS = 60;
/** In active use, renew once less than this is left: it also moves the server's inactivity limit forward. */
const RENEW_IN_USE_SECONDS = 4 * 60 * 60;

let inFlight: Promise<RefreshOutcome> | null = null;

const secondsLeft = (token: string): number | null => {
  const claims = JwtService.decodeToken(token);
  return claims?.exp ? claims.exp - Math.floor(Date.now() / 1000) : null;
};

/** True when the access token is expired or about to expire. */
export function isAccessTokenStale(token: string | null | undefined): boolean {
  if (!token) return true;
  if (TokenStorage.wasJustIssued(token)) return false; // wrong phone clock: don't refresh on every request
  const left = secondsLeft(token);
  return left === null || left <= EARLY_REFRESH_SECONDS;
}

/** True only when the token can no longer be used at all. */
export function isAccessTokenExpired(token: string | null | undefined): boolean {
  if (!token) return true;
  return !TokenStorage.wasJustIssued(token) && JwtService.isTokenExpired(token);
}

async function doRefresh(): Promise<RefreshOutcome> {
  // While impersonating, the stored refresh token belongs to the admin — never swap identities.
  if ((await SecureStorage.getItem('crm_is_impersonating')) === 'true') return 'unavailable';
  const epoch = TokenStorage.getSessionEpoch();
  const stored = await TokenStorage.getRefreshToken();
  if (!stored) return 'unavailable';
  try {
    const res: any = await authApi.refresh(stored);
    const data = res?.data ?? res;
    if (epoch !== TokenStorage.getSessionEpoch()) return 'unavailable'; // signed out meanwhile: drop the reply
    if (!data?.token) {
      console.warn('[AUTH] Refresh answered without a token');
      return 'unavailable';
    }
    // The server rotates the refresh token on every call — always keep the newest one.
    await TokenStorage.saveTokens(data.token, data.refreshToken || stored);
    if (__DEV__) console.log('[AUTH] Access token refreshed');
    return 'ok';
  } catch (error: any) {
    if (epoch !== TokenStorage.getSessionEpoch()) return 'unavailable';
    const status = error?.response?.status;
    // Only our own API's 401 ends the session; a login page or proxy error is not an answer about the token
    if (status === 401 && error.response.data && typeof error.response.data === 'object') {
      console.warn('[AUTH] Refresh token rejected by the server');
      return 'rejected';
    }
    console.warn('[AUTH] Token refresh unavailable:', status ?? error?.code ?? error?.message);
    return 'unavailable';
  }
}

/**
 * Exchange the stored refresh token for a new access token. Concurrent callers share one request —
 * the server rotates refresh tokens, and reusing a consumed one revokes the whole session.
 */
export function refreshAccessToken(): Promise<RefreshOutcome> {
  if (!inFlight) {
    inFlight = doRefresh().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

/** Call when the app comes to the foreground. Never signs anyone out: a real expiry shows on the next request. */
export async function renewSessionInUse(): Promise<void> {
  const token = await TokenStorage.getAccessToken();
  if (!token || TokenStorage.wasJustIssued(token)) return;
  const left = secondsLeft(token);
  if (left !== null && left < RENEW_IN_USE_SECONDS) await refreshAccessToken();
}
