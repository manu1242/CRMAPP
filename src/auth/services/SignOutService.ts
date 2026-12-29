import { AxiosRequestConfig } from 'axios';
import { apiClient } from '../../api/apiClient';
import { API_ENDPOINTS } from '../../api/endpoints';
import { getApiUrl } from '../../api/remoteConfig';
import { DeviceNotificationService } from '../../Services/DeviceNotificationService';
import { NotificationService } from '../../Services/NotificationService';
import { TokenStorage } from '../storage/TokenStorage';
import { authApi } from '../api/auth.api';
import { isAccessTokenStale } from './TokenRefresher';

const TIMEOUT_MS = 8000;

export interface EndingSession {
  accessToken: string | null;
  refreshToken: string | null;
  apiUrl: string;
}

/** Copy of the session's credentials, taken before sign-out clears them. */
export function captureEndingSession(): EndingSession {
  return {
    accessToken: TokenStorage.getAccessTokenSync(),
    refreshToken: TokenStorage.getRefreshTokenSync(),
    apiUrl: getApiUrl(),
  };
}

/**
 * Takes this phone off the user's push list and ends the session on the server, using the ended session's own
 * token. Never touches the tokens now stored on the phone: the next user may already have signed in.
 */
export async function signOutOnServer(ending: EndingSession): Promise<void> {
  const configFor = (token: string): AxiosRequestConfig => ({
    explicitAuth: true,
    baseURL: ending.apiUrl,
    timeout: TIMEOUT_MS,
    headers: { Authorization: `Bearer ${token}` },
  });

  let token = ending.accessToken;
  if (token && isAccessTokenStale(token) && ending.refreshToken) {
    try {
      const res: any = await apiClient.post(
        API_ENDPOINTS.AUTH.REFRESH, { refreshToken: ending.refreshToken }, configFor(token));
      token = res?.data?.token ?? token;
    } catch {
      // The clean-up below fails with the old token and falls back to the phone's own unregistration
    }
  }

  const config = token ? configFor(token) : null;
  await DeviceNotificationService.releaseDevice(
    config ? (expoToken, nativeToken) => NotificationService.unregisterDeviceToken(expoToken, nativeToken, config) : null
  );
  if (config) await authApi.logout(config);
}
