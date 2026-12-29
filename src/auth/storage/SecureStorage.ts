import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const isWeb = Platform.OS === 'web';

/** Saves to the Keychain / Keystore and reads it back: some phones accept a write and then lose it. */
async function writeSecure(key: string, value: string): Promise<boolean> {
  try {
    await SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK });
    return (await SecureStore.getItemAsync(key)) === value;
  } catch (err: any) {
    console.warn(`[SecureStorage] Secure store unavailable for ${key}:`, err?.message);
    return false;
  }
}

/**
 * Values live in the Keychain / Keystore. AsyncStorage holds a copy only when the secure store fails on this
 * phone, so a copy found there is always the newest value. (Older app versions wrote both every time; their
 * copy is moved into the secure store the first time it is read.)
 */
export const SecureStorage = {
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      if (isWeb) {
        localStorage.setItem(key, value);
        return;
      }
      if (await writeSecure(key, value)) {
        await AsyncStorage.removeItem(key);
      } else {
        await AsyncStorage.setItem(key, value);
      }
    } catch (error: any) {
      console.error(`[SecureStorage] Error saving ${key}:`, error?.message);
    }
  },

  getItem: async (key: string): Promise<string | null> => {
    if (isWeb) {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    }

    try {
      const copy = await AsyncStorage.getItem(key);
      if (copy) {
        if (await writeSecure(key, copy)) await AsyncStorage.removeItem(key);
        return copy;
      }
    } catch (err: any) {
      console.warn(`[SecureStorage] Could not check the fallback copy of ${key}:`, err?.message);
    }

    // The Keystore can fail for a moment right after start-up: try twice before reporting "nothing saved"
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return (await SecureStore.getItemAsync(key)) || null;
      } catch (err: any) {
        console.warn(`[SecureStorage] Could not read ${key}:`, err?.message);
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    }
    return null;
  },

  removeItem: async (key: string): Promise<void> => {
    if (isWeb) {
      try {
        localStorage.removeItem(key);
      } catch { /* storage blocked */ }
      return;
    }
    await Promise.allSettled([SecureStore.deleteItemAsync(key), AsyncStorage.removeItem(key)]);
  },
};
