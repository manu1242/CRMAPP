import { ComponentType, useCallback, useEffect, useRef } from 'react';
import { NativeModules } from 'react-native';

// EAS Observe requires the native module 'ExpoAppMetrics' to be present in the binary.
// Expo Go does not bundle this native module. We check its presence directly to prevent crashes.
const hasNativeModule = !!(
  (typeof globalThis !== 'undefined' && (globalThis as any).ExpoModules?.ExpoAppMetrics) ||
  NativeModules?.ExpoAppMetrics
);

let Observe: any = null;
let ObserveRoot: any = null;
let useObserveHook: any = null;

if (hasNativeModule) {
  try {
    // Dynamically require the package so static imports do not run when the native module is missing
    const expoObserve = require('expo-observe');
    Observe = expoObserve.Observe;
    ObserveRoot = expoObserve.ObserveRoot;
    useObserveHook = expoObserve.useObserve;

    // Configure EAS Observe metrics reporting
    if (Observe) {
      Observe.configure({
        dispatchInDebug: true,
        integrations: {
          'expo-router': true,
        },
      });
    }
  } catch (err) {
    console.warn('[EAS Observe] Failed to load native modules (this is expected in simulators without built dev clients):', err);
  }
}

/**
 * Wraps a Root component with EAS Observe metrics reporting.
 * Automatically acts as a no-op fallback when running inside Expo Go or if native modules are missing.
 */
export function wrapObserveRoot<T extends ComponentType<any>>(Component: T): T {
  if (ObserveRoot && typeof ObserveRoot.wrap === 'function') {
    return ObserveRoot.wrap(Component);
  }
  return Component;
}

type MarkInteractive = (() => void) | null;

/**
 * expo-observe's hook when its native module is present, otherwise a no-op hook. Chosen ONCE at module load,
 * so every render calls the same hooks in the same order.
 */
const useObserveMarker: () => MarkInteractive = useObserveHook
  ? () => useObserveHook().markInteractive ?? null
  : () => null;

/**
 * Hook to signal that a route is fully interactive for the user.
 * Automatically acts as a no-op fallback when running inside Expo Go or if native modules are missing.
 *
 * The returned `markInteractive` keeps the SAME identity for the component's lifetime. Screens call it from
 * `useEffect(..., [markInteractive])`; a new function on every render re-ran that effect on every render
 * (expo-observe's own function also changes whenever the route info changes), which looped forever on the
 * login screen after logout while the dashboard was still mounted underneath ("Maximum update depth exceeded").
 */
export function useSafeObserve() {
  const marker = useObserveMarker();
  const latest = useRef<MarkInteractive>(marker);
  useEffect(() => {
    latest.current = marker;
  }, [marker]);

  const markInteractive = useCallback(() => {
    try {
      latest.current?.();
    } catch (err) {
      console.warn('[EAS Observe] markInteractive failed:', err);
    }
  }, []);

  return { markInteractive };
}
