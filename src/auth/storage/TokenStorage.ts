import { SecureStorage } from './SecureStorage';
import { axiosInstance } from '../../api/axios';

const ACCESS_TOKEN_KEY = 'crm_access_token';
const REFRESH_TOKEN_KEY = 'crm_refresh_token';

let memoryAccessToken: string | null = null;
let memoryRefreshToken: string | null = null;
/** Goes up on every sign-out, so work started in an earlier session can tell that it is out of date. */
let sessionEpoch = 0;
/** The token the server issued most recently in this app run, and when. */
let issued: { token: string; at: number } | null = null;

/** A token this fresh is valid whatever the phone's clock says. */
const TRUST_ISSUED_MS = 5 * 60 * 1000;

export const TokenStorage = {
  /** An empty refreshToken keeps the stored one (while impersonating it belongs to the admin). */
  saveTokens: async (accessToken: string, refreshToken: string): Promise<void> => {
    memoryAccessToken = accessToken;
    memoryRefreshToken = refreshToken;
    issued = accessToken ? { token: accessToken, at: Date.now() } : null;

    if (accessToken) {
      axiosInstance.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;
    }

    // Refresh token first: it has already replaced the old one on the server, so losing it ends the session
    if (refreshToken) {
      await SecureStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    }
    await SecureStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  },

  getAccessToken: async (): Promise<string | null> => {
    if (memoryAccessToken) {
      return memoryAccessToken;
    }
    const epoch = sessionEpoch;
    const token = await SecureStorage.getItem(ACCESS_TOKEN_KEY);
    if (epoch !== sessionEpoch || memoryAccessToken) return memoryAccessToken;
    if (token) {
      memoryAccessToken = token;
      axiosInstance.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    }
    return token;
  },

  getAccessTokenSync: (): string | null => {
    return memoryAccessToken;
  },

  getRefreshTokenSync: (): string | null => {
    return memoryRefreshToken;
  },

  getRefreshToken: async (): Promise<string | null> => {
    if (memoryRefreshToken) {
      return memoryRefreshToken;
    }
    const epoch = sessionEpoch;
    const rToken = await SecureStorage.getItem(REFRESH_TOKEN_KEY);
    if (epoch !== sessionEpoch || memoryRefreshToken) return memoryRefreshToken;
    if (rToken) {
      memoryRefreshToken = rToken;
    }
    return rToken;
  },

  getSessionEpoch: (): number => sessionEpoch,

  /** The server issued this token moments ago, so an "expired" reading means the phone's clock is wrong. */
  wasJustIssued: (token: string | null | undefined): boolean => {
    if (!issued || !token || issued.token !== token) return false;
    const age = Date.now() - issued.at;
    return age >= 0 && age < TRUST_ISSUED_MS;
  },

  clearTokens: async (): Promise<void> => {
    sessionEpoch++;
    memoryAccessToken = null;
    memoryRefreshToken = null;
    issued = null;
    delete axiosInstance.defaults.headers.common['Authorization'];
    await SecureStorage.removeItem(ACCESS_TOKEN_KEY);
    await SecureStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};
