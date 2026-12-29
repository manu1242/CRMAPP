import axios from 'axios';
import { getApiUrl, getPlatformApiUrl } from './remoteConfig';

/**
 * Centralized Axios instance with dynamic multi-tenant baseURL resolution.
 *
 * Auth endpoints (login, workspace picker, password reset) always route to
 * the central platform domain (e.g. https://uproptech.com).
 *
 * Post-auth endpoints dynamically route to the company-specific subdomain
 * (e.g. https://hiriseenterprises.uproptech.com or https://srinainikaproperties.uproptech.com)
 * or remain on the platform domain for SuperAdmin.
 */
const DEFAULT_TIMEOUT_MS = Number(process.env.EXPO_PUBLIC_API_TIMEOUT) || 30000;
/** Uploads (photos, documents) get longer than the default so they finish on 2G/3G or weak 4G. */
const UPLOAD_TIMEOUT_MS = 120 * 1000;

export const axiosInstance = axios.create({
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  timeout: DEFAULT_TIMEOUT_MS,
});

declare module 'axios' {
  interface AxiosRequestConfig {
    /**
     * The request already carries its own host and Authorization header (sign-out clean-up, which runs after
     * the session has been cleared). Interceptors leave it alone and never treat its 401 as a session expiry.
     */
    explicitAuth?: boolean;
  }
}

axiosInstance.interceptors.request.use((config) => {
  if (config.explicitAuth) return config;
  const url = config.url || '';
  const isAuthEndpoint = (
    url.includes('/api/v1/auth/login') ||
    url.includes('/api/v1/auth/login-workspace') ||
    url.includes('/account/forgotpassword') ||
    url.includes('/account/resetpasswordwithtoken') ||
    url.includes('/account/resetpassword') ||
    url.includes('/api/v1/public/')
  );

  // Any multipart upload: extend the timeout unless the caller already chose a longer one
  if (typeof FormData !== 'undefined' && config.data instanceof FormData && (config.timeout ?? 0) < UPLOAD_TIMEOUT_MS) {
    config.timeout = UPLOAD_TIMEOUT_MS;
  }

  if (isAuthEndpoint) {
    config.baseURL = getPlatformApiUrl();
  } else {
    config.baseURL = getApiUrl();
  }

  return config;
});
