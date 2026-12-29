import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { AxiosError } from 'axios';
import { phone } from './fakes.mjs';
import { axiosInstance } from '../src/api/axios.ts';
import { setupInterceptors } from '../src/api/interceptors.ts';
import { apiClient } from '../src/api/apiClient.ts';
import { TokenStorage } from '../src/auth/storage/TokenStorage.ts';
import { SecureStorage } from '../src/auth/storage/SecureStorage.ts';
import { SessionStorage } from '../src/auth/storage/SessionStorage.ts';
import { SessionService } from '../src/auth/services/SessionService.ts';
import { refreshAccessToken, renewSessionInUse } from '../src/auth/services/TokenRefresher.ts';
import { useAuthStore } from '../src/auth/store/authStore.ts';
import { resetSessionExpiryGuard } from '../src/api/sessionExpiryGuard.ts';
import { DeviceNotificationService } from '../src/Services/DeviceNotificationService.ts';

setupInterceptors();
const REFRESH = '/api/v1/auth/refresh';
const LEADS = '/api/v1/leads/1';
let serial = 0;
const jwt = (hoursLeft) => {
  const body = { exp: Math.floor(Date.now() / 1000 + hoursLeft * 3600), n: ++serial, TenantId: '3' };
  return ['{}', JSON.stringify(body)].map((part) => Buffer.from(part).toString('base64url')).join('.') + '.sig';
};
const user = { username: 'asha', role: 'Agent', tenantId: 3, subdomain: 'acme', userId: 9 };

/** url fragment → (config) => [status, body] | Error */
let server = {};
let calls = [];
axiosInstance.defaults.adapter = async (config) => {
  await new Promise((resolve) => setTimeout(resolve, 5));
  const auth = String(config.headers.Authorization || '').replace('Bearer ', '');
  calls.push({ url: config.url, auth, base: config.baseURL, body: config.data && JSON.parse(config.data) });
  const key = Object.keys(server).find((part) => config.url.includes(part));
  const answer = key ? server[key]({ auth, body: config.data && JSON.parse(config.data) }) : [200, { success: true, data: {} }];
  if (answer instanceof Error) throw new AxiosError(answer.message, 'ERR_NETWORK', config, {});
  const [status, data] = answer;
  const response = { status, data, headers: {}, config, request: {} };
  if (status >= 400) throw new AxiosError(`HTTP ${status}`, 'ERR_BAD', config, {}, response);
  return response;
};
const count = (part) => calls.filter((call) => call.url.includes(part)).length;
const refreshed = (token) => () => [200, { success: true, data: { token, refreshToken: `r-${++serial}` } }];
const OFFLINE = () => new Error('Network Error');
const flush = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

async function signedIn(access, refresh = 'r-0') {
  await TokenStorage.saveTokens(access, refresh);
  await SessionStorage.saveUserSession(user);
  useAuthStore.setState({ user, isAuthenticated: true, isImpersonating: false, authStatus: 'authenticated' });
}
/** Tokens as they are after the app was closed and reopened later. */
async function restarted(access, refresh = 'r-0') {
  await signedIn(access, refresh);
  await TokenStorage.clearTokens();
  await SecureStorage.setItem('crm_access_token', access);
  if (refresh) await SecureStorage.setItem('crm_refresh_token', refresh);
  useAuthStore.setState({ user: null, isAuthenticated: false });
}

beforeEach(async () => {
  await TokenStorage.clearTokens();
  Object.assign(phone, { os: 'android', secureFails: false, toasts: [], nativeUnregistered: 0, expoToken: 'ExponentPushToken[phone-A]', nativeToken: 'fcm-native-A' });
  phone.secure.clear();
  phone.plain.clear();
  resetSessionExpiryGuard();
  server = {};
  calls = [];
});

test('many requests with an expired token share one refresh and all succeed', async () => {
  const fresh = jwt(8);
  await restarted(jwt(-1));
  useAuthStore.setState({ user, isAuthenticated: true });
  server = { [REFRESH]: refreshed(fresh), [LEADS]: ({ auth }) => (auth === fresh ? [200, { ok: true }] : [401, {}]) };
  const results = await Promise.all(Array.from({ length: 8 }, () => apiClient.get(LEADS)));
  assert.equal(results.filter((r) => r.ok).length, 8);
  assert.equal(count(REFRESH), 1);
  assert.match(phone.secure.get('crm_refresh_token'), /^r-\d+$/);
  assert.notEqual(phone.secure.get('crm_refresh_token'), 'r-0');
});

test('a 401 is retried once with a new token, never in a loop', async () => {
  await signedIn(jwt(5));
  server = { [REFRESH]: refreshed(jwt(8)), [LEADS]: () => [401, {}] };
  await assert.rejects(apiClient.get(LEADS));
  assert.equal(count(LEADS), 2);
  assert.equal(count(REFRESH), 1);
  assert.equal(useAuthStore.getState().isAuthenticated, true);
});

for (const [name, answer] of [['offline', OFFLINE], ['500', () => [500, {}]], ['503', () => [503, {}]], ['403', () => [403, {}]], ['a proxy login page', () => [401, '<html>']], ['no token in the reply', () => [200, { success: true }]]]) {
  test(`stays signed in when the refresh fails with ${name}`, async () => {
    await signedIn(jwt(5));
    server = { [REFRESH]: answer, [LEADS]: () => [401, {}] };
    await assert.rejects(apiClient.get(LEADS));
    assert.equal(useAuthStore.getState().isAuthenticated, true);
    assert.equal(await TokenStorage.getRefreshToken(), 'r-0');
  });
}

for (const status of [403, 404, 500]) {
  test(`HTTP ${status} on a normal request never signs out`, async () => {
    await signedIn(jwt(5));
    server = { [LEADS]: () => [status, { success: false }] };
    await assert.rejects(apiClient.get(LEADS));
    assert.equal(useAuthStore.getState().isAuthenticated, true);
    assert.equal(count(REFRESH), 0);
  });
}

test('a refused refresh token ends the session once, with one message', async () => {
  await signedIn(jwt(5));
  server = { [REFRESH]: () => [401, { success: false }], [LEADS]: () => [401, {}] };
  await Promise.allSettled([apiClient.get(LEADS), apiClient.get(LEADS), apiClient.get(LEADS)]);
  assert.equal(useAuthStore.getState().isAuthenticated, false);
  assert.equal(phone.toasts.filter((toast) => toast.text1 === 'Session Expired').length, 1);
  assert.equal(phone.secure.get('crm_refresh_token'), undefined);
});

test('renewing in the background never signs out and skips a token with time left', async () => {
  await restarted(jwt(2));
  useAuthStore.setState({ user, isAuthenticated: true });
  server = { [REFRESH]: () => [401, { success: false }] };
  await renewSessionInUse();
  assert.equal(count(REFRESH), 1);
  assert.equal(useAuthStore.getState().isAuthenticated, true);
  await TokenStorage.clearTokens();
  await restarted(jwt(7));
  await renewSessionInUse();
  assert.equal(count(REFRESH), 1);
});

test("a wrong phone clock doesn't refresh on every request or end the session", async () => {
  await restarted(jwt(-20)); // the phone's clock is a day ahead: every token looks expired
  const fresh = jwt(-12);
  server = { [REFRESH]: refreshed(fresh), '/api/v1/profile': () => [200, { success: true, data: user }] };
  assert.equal((await SessionService.initializeSession())?.username, 'asha');
  await apiClient.get(LEADS);
  await apiClient.get(LEADS);
  assert.equal(count(REFRESH), 1);
});

test('start-up: expired access token is renewed; offline keeps the saved user; refused ends it', async () => {
  await restarted(jwt(-1));
  server = { [REFRESH]: refreshed(jwt(8)), '/api/v1/profile': () => [200, { success: true, data: user }] };
  assert.equal((await SessionService.initializeSession())?.username, 'asha');

  await restarted(jwt(-1));
  server = { [REFRESH]: OFFLINE, '/api/v1/profile': OFFLINE };
  assert.equal((await SessionService.initializeSession())?.username, 'asha');
  assert.equal(phone.secure.get('crm_refresh_token'), 'r-0');

  await restarted(jwt(-1));
  server = { [REFRESH]: () => [401, { success: false }] };
  assert.equal(await SessionService.initializeSession(), null);
  assert.equal(phone.secure.has('crm_refresh_token'), false);
});

test('start-up: a 404 page from the web server is not "account deleted", our API saying so is', async () => {
  await restarted(jwt(5));
  server = { '/api/v1/profile': () => [404, '<html>'] };
  assert.equal((await SessionService.initializeSession())?.username, 'asha');
  server = { '/api/v1/profile': () => [404, { success: false, message: 'User not found' }] };
  assert.equal(await SessionService.initializeSession(), null);
});

test('sign-out uses the old session, and a late clean-up leaves the next user alone', async () => {
  const old = jwt(5);
  await signedIn(old, 'r-old');
  await DeviceNotificationService.init();
  calls = [];
  await useAuthStore.getState().logout(true);
  const next = jwt(8);
  await TokenStorage.saveTokens(next, 'r-next');
  await flush(120);
  const cleanUp = calls.filter((call) => /unregister-token|auth\/logout/.test(call.url));
  assert.deepEqual(cleanUp.map((call) => call.auth), [old, old]);
  assert.deepEqual(cleanUp[0].body, { token: 'ExponentPushToken[phone-A]', deviceToken: 'fcm-native-A' });
  assert.equal(await TokenStorage.getAccessToken(), next);
  assert.equal(phone.nativeUnregistered, 0);
});

test('sign-out while offline gives up the push token on the phone', async () => {
  await signedIn(jwt(5));
  await DeviceNotificationService.init();
  server = { 'unregister-token': OFFLINE, 'auth/logout': OFFLINE };
  await useAuthStore.getState().logout(true);
  await flush();
  assert.equal(phone.nativeUnregistered, 1);
});

test('a refresh answered after sign-out is thrown away', async () => {
  await signedIn(jwt(5));
  server = { [REFRESH]: refreshed(jwt(8)) };
  const late = refreshAccessToken();
  await flush(2);
  await TokenStorage.clearTokens();
  assert.equal(await late, 'unavailable');
  assert.equal(await TokenStorage.getAccessToken(), null);
});

test('tokens live in the secure store; the plain copy is only a fallback', async () => {
  await SecureStorage.setItem('k', 'one');
  assert.equal(phone.plain.has('k'), false);
  phone.plain.set('k', 'newer'); // left by an older app version, which always wrote both
  assert.equal(await SecureStorage.getItem('k'), 'newer');
  assert.equal(phone.secure.get('k'), 'newer');
  assert.equal(phone.plain.has('k'), false);
  phone.secureFails = true;
  await SecureStorage.setItem('k', 'fallback');
  assert.equal(await SecureStorage.getItem('k'), 'fallback');
});
