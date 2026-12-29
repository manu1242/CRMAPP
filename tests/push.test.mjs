import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { AxiosError } from 'axios';
import { phone } from './fakes.mjs';
import { axiosInstance } from '../src/api/axios.ts';
import { TokenStorage } from '../src/auth/storage/TokenStorage.ts';
import { SecureStorage } from '../src/auth/storage/SecureStorage.ts';
import { useAuthStore } from '../src/auth/store/authStore.ts';
import { DeviceNotificationService as push } from '../src/Services/DeviceNotificationService.ts';

let calls = [];
let answer = () => [200, { success: true, data: {} }];
axiosInstance.defaults.adapter = async (config) => {
  await new Promise((resolve) => setTimeout(resolve, 3));
  const body = config.data ? JSON.parse(config.data) : config.params;
  calls.push({ url: config.url, body });
  const [status, data] = answer(config.url);
  const response = { status, data, headers: {}, config, request: {} };
  if (status >= 400) throw new AxiosError('x', 'ERR', config, {}, response);
  return response;
};
const saves = () => calls.filter((call) => call.url.endsWith('/save-token')).map((call) => call.body);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const router = { push: (route) => phone.pushed.push(route) };
let tapId = 0;
const tap = (data, identifier = `n${++tapId}`) => ({ notification: { request: { identifier, content: { data } } } });

beforeEach(async () => {
  await push.releaseDevice(null);
  Object.assign(phone, {
    os: 'android', permission: { status: 'granted', canAskAgain: true }, permissionRequests: 0, pushed: [], toasts: [],
    expoToken: 'ExponentPushToken[phone-A]', nativeToken: 'fcm-native-A',
  });
  phone.secure.clear();
  phone.plain.clear();
  await TokenStorage.clearTokens();
  await TokenStorage.saveTokens('token', 'refresh');
  useAuthStore.setState({ user: { username: 'asha', role: 'Agent', tenantId: 3, userId: 9 }, isAuthenticated: true });
  push.setNavigationReady(false);
  push.clearPendingNavigation();
  answer = () => [200, { success: true, data: {} }];
  calls = [];
});

test('Android registers both tokens, each in its own field; iPhone only the Expo token', async () => {
  await push.init();
  assert.deepEqual(saves(), [{ token: 'ExponentPushToken[phone-A]', platform: 'Android', deviceToken: 'fcm-native-A' }]);
  phone.os = 'ios';
  calls = [];
  await push.init();
  assert.deepEqual(saves(), [{ token: 'ExponentPushToken[phone-A]', platform: 'iOS' }]);
});

test('without an Expo token the Firebase token is never sent as an Expo token', async () => {
  phone.expoToken = null;
  await push.init();
  assert.deepEqual(saves(), [{ token: '', platform: 'Android', deviceToken: 'fcm-native-A' }]);
  await push.releaseDevice(async (expo, native) => { assert.equal(expo, null); assert.equal(native, 'fcm-native-A'); });
});

test('simultaneous calls register once', async () => {
  await Promise.all([push.init(), push.init(), push.init()]);
  assert.equal(saves().length, 1);
});

test('nothing is registered while signed out, impersonating, or without permission', async () => {
  await SecureStorage.setItem('crm_is_impersonating', 'true');
  await push.init();
  await SecureStorage.removeItem('crm_is_impersonating');
  phone.permission = { status: 'denied', canAskAgain: false };
  await push.init();
  assert.equal(phone.permissionRequests, 0);
  phone.permission = { status: 'granted', canAskAgain: true };
  await TokenStorage.clearTokens();
  await push.init();
  assert.equal(saves().length, 0);
});

test('a replaced push token is registered again; the same token is not', async () => {
  await push.init();
  phone.onToken({ data: 'fcm-native-A' });
  await wait(40);
  assert.equal(saves().length, 1);
  phone.nativeToken = 'fcm-native-B';
  phone.onToken({ data: 'fcm-native-B' });
  await wait(40);
  assert.equal(saves().at(-1).deviceToken, 'fcm-native-B');
});

test('a rejected registration is not repeated on the old endpoint', async () => {
  answer = () => [400, { success: false }];
  await push.init();
  assert.deepEqual(calls.map((call) => call.url), ['/api/v1/notifications/save-token']);
});

test('a new sign-in waits until the previous user is off the phone', async () => {
  await push.init();
  calls = [];
  let released = false;
  push.releaseDevice(async () => { await wait(30); released = true; return { success: true }; });
  await push.init();
  assert.equal(released, true);
  assert.equal(saves().length, 1);
});

test('cold start: the tap waits for the signed-in app, opens the lead once, and is marked read', async () => {
  phone.lastResponse = tap({ type: 'FollowUpReminder', relatedEntityId: '981', notificationId: '7', link: '/leaddetails/2a0123456789' }, 'cold');
  push.setupNotificationResponseHandler(router);
  await wait(20);
  assert.deepEqual(phone.pushed, []);
  phone.onResponse(phone.lastResponse); // Android reports the same tap again
  push.setNavigationReady(true);
  await wait(800); // the app waits 300 ms; the rest is room for a busy computer
  assert.deepEqual(phone.pushed, ['/admin/leads/42']);
  assert.equal(calls.filter((call) => call.url.endsWith('mark-read-by-entity')).length, 1);
  phone.lastResponse = null;
});

test('running app: two different alerts both open, a double tap opens once', async () => {
  push.setupNotificationResponseHandler(router);
  push.setNavigationReady(true);
  phone.onResponse(tap({ relatedEntityType: 'Lead', relatedEntityId: '5', notificationId: '50' }));
  phone.onResponse(tap({ relatedEntityType: 'Lead', relatedEntityId: '5', notificationId: '50' }));
  phone.onResponse(tap({ relatedEntityType: 'Lead', relatedEntityId: '6', notificationId: '51' }));
  await wait(20);
  assert.deepEqual(phone.pushed, ['/admin/leads/5', '/admin/leads/6']);
});

test('the server is asked for the lead when the payload has none', async () => {
  const cases = [
    [[200, { data: { status: 'ok', leadId: 42 } }], ['/admin/leads/42'], 0],
    [[200, { data: { status: 'no_access', message: 'This lead is no longer assigned to you.' } }], [], 1],
    [[200, { data: { status: 'deleted', message: 'This lead has been deleted.' } }], [], 1],
    [[404, {}], ['/admin/Tasks'], 0], // server not updated yet
    [[500, {}], [], 1],
  ];
  push.setupNotificationResponseHandler(router);
  push.setNavigationReady(true);
  let id = 100;
  for (const [reply, opened, toasts] of cases) {
    phone.pushed = [];
    phone.toasts = [];
    answer = (url) => (url.endsWith('/resolve') ? reply : [200, {}]);
    phone.onResponse(tap({ type: 'FollowUp', relatedEntityId: '981', notificationId: String(++id) }));
    await wait(30);
    assert.deepEqual(phone.pushed, opened);
    assert.equal(phone.toasts.length, toasts);
  }
});

test('device status never contains a token', async () => {
  await push.init();
  const text = JSON.stringify(await push.getDeviceStatus());
  assert.doesNotMatch(text, /phone-A|fcm-native/);
  assert.match(text, /"hasExpoToken":true/);
});
