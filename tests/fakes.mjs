/** In-memory phone: storage, notification system, navigation. Tests read and change `phone`. */
export const phone = {
  os: 'android', secure: new Map(), plain: new Map(), secureFails: false,
  permission: { status: 'granted', canAskAgain: true }, permissionRequests: 0,
  expoToken: 'ExponentPushToken[phone-A]', nativeToken: 'fcm-native-A', nativeUnregistered: 0,
  toasts: [], pushed: [], onResponse: null, onToken: null, lastResponse: null, appState: [],
};

const theme = { useTheme: () => ({ isDark: false }) };

const store = () => {
  const state = {};
  const api = new Proxy({}, { get: () => async () => undefined });
  const hook = () => state;
  hook.getState = () => api;
  hook.setState = () => {};
  return hook;
};

const wait = () => new Promise((resolve) => setImmediate(resolve));

const asyncStorage = {
  getItem: async (key) => { await wait(); return phone.plain.get(key) ?? null; },
  setItem: async (key, value) => { await wait(); phone.plain.set(key, value); },
  removeItem: async (key) => { await wait(); phone.plain.delete(key); },
  multiRemove: async (keys) => { await wait(); keys.forEach((key) => phone.plain.delete(key)); },
};

const guard = () => { if (phone.secureFails) throw new Error('keystore unavailable'); };

export const modules = {
  'react-native': {
    Platform: { get OS() { return phone.os; }, select: (o) => o[phone.os] ?? o.default },
    AppState: { addEventListener: (_, fn) => { phone.appState.push(fn); return { remove() {} }; }, currentState: 'active' },
    View: 'View', TextInput: 'TextInput', TouchableOpacity: 'TouchableOpacity',
    Linking: { openURL: async () => {}, openSettings: async () => {}, sendIntent: async () => {} },
  },
  'lucide-react-native': { Eye: 'Eye', EyeOff: 'EyeOff' },
  'expo-constants': { default: { expoConfig: { extra: { eas: { projectId: 'test' } } } } },
  'expo-secure-store': {
    AFTER_FIRST_UNLOCK: 0,
    getItemAsync: async (key) => { await wait(); guard(); return phone.secure.get(key) ?? null; },
    setItemAsync: async (key, value) => { await wait(); guard(); phone.secure.set(key, value); },
    deleteItemAsync: async (key) => { await wait(); guard(); phone.secure.delete(key); },
  },
  '@react-native-async-storage/async-storage': { default: asyncStorage },
  'react-native-toast-message': { default: { show: (toast) => phone.toasts.push(toast) } },
  'expo-router': { router: {}, useRouter: () => ({}) },
  'expo-notifications': {
    setNotificationHandler() {},
    AndroidImportance: { NONE: 0, HIGH: 4, MAX: 5 },
    setNotificationChannelAsync: async (id, channel) => ({ id, ...channel }),
    getNotificationChannelAsync: async (id) => ({ id, name: id, importance: 4 }),
    getPermissionsAsync: async () => phone.permission,
    requestPermissionsAsync: async () => { phone.permissionRequests++; return phone.permission; },
    getDevicePushTokenAsync: async () => ({ type: 'android', data: phone.nativeToken }),
    getExpoPushTokenAsync: async () => { if (!phone.expoToken) throw new Error('expo offline'); return { data: phone.expoToken }; },
    addPushTokenListener: (fn) => { phone.onToken = fn; return { remove() {} }; },
    unregisterForNotificationsAsync: async () => { phone.nativeUnregistered++; },
    getLastNotificationResponseAsync: async () => phone.lastResponse,
    clearLastNotificationResponse() {},
    addNotificationResponseReceivedListener: (fn) => { phone.onResponse = fn; return { remove() {} }; },
    addNotificationReceivedListener: () => ({ remove() {} }),
  },
  stores: {
    downloadAndShareFile: async () => {},
    ...theme,
    queryClient: { cancelQueries() {}, clear() {}, invalidateQueries() {} },
    QueryPersister: { clearCache: async () => {} },
    usePermissionStore: store(), useRolePermissionsStore: store(), useLeadStore: store(), useUserStore: store(),
    useTenantFilterStore: store(), useLeadFiltersStore: store(), useInactivityReasonStore: store(),
    resetNavigationLock() {},
  },
};
