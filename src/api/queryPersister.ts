import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';

const CACHE_KEY = 'CRM_QUERY_CACHE_V1';
const MAX_ITEM_SIZE_BYTES = 20 * 1024; // 20 KB per query
const MAX_TOTAL_SIZE_BYTES = 200 * 1024; // 200 KB total
/** Write at most once per this window while the app is in use (throttle, not debounce: a busy screen
 * firing cache events every second no longer re-serialises the whole cache each time). */
const SAVE_THROTTLE_MS = 30 * 1000;

let saveTimeout: ReturnType<typeof setTimeout> | null = null;

export interface PersistedQueryData {
  timestamp: number;
  queries: Array<{
    queryKey: readonly unknown[];
    data: unknown;
    /** When this query's data was fetched (ms epoch). Optional for snapshots written by older builds. */
    updatedAt?: number;
  }>;
}

// Exclude sensitive, volatile, and heavy queries (images, files, blobs, passwords, tokens)
const EXCLUDED_KEY_PARTS = ['token', 'password', 'auth', 'image', 'document', 'file', 'download', 'upload', 'blob', 'avatar'];

async function writeCache(queryClient: QueryClient): Promise<void> {
  try {
    const serializedEntries: string[] = [];
    let currentTotalSize = 0;

    for (const query of queryClient.getQueryCache().getAll()) {
      // Skip queries that failed or have no data
      if (query.state.status !== 'success' || query.state.data === undefined || query.state.data === null) {
        continue;
      }

      const keyStr = JSON.stringify(query.queryKey).toLowerCase();
      if (EXCLUDED_KEY_PARTS.some((part) => keyStr.includes(part))) continue;

      try {
        const serializedData = JSON.stringify(query.state.data);
        const itemSize = serializedData.length;

        // Skip items larger than 20 KB
        if (itemSize > MAX_ITEM_SIZE_BYTES) continue;
        // Stop if total size exceeds limit
        if (currentTotalSize + itemSize > MAX_TOTAL_SIZE_BYTES) break;

        currentTotalSize += itemSize;
        // Reuse the string already built for the size check instead of serialising the data twice
        serializedEntries.push(
          `{"queryKey":${JSON.stringify(query.queryKey)},"data":${serializedData},"updatedAt":${query.state.dataUpdatedAt || 0}}`
        );
      } catch {
        // Skip non-serializable items
      }
    }

    if (serializedEntries.length === 0) return;

    const payload = `{"timestamp":${Date.now()},"queries":[${serializedEntries.join(',')}]}`;
    await AsyncStorage.setItem(CACHE_KEY, payload);
  } catch (err: any) {
    // Handle SQLite Full error gracefully by pruning cache
    if (err?.message?.includes('SQLITE_FULL') || err?.code === 13) {
      AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
    }
  }
}

/**
 * Persists selected lightweight, non-sensitive TanStack Query cache entries to AsyncStorage.
 * Prevents SQLite disk full errors by applying throttling, strict size caps, and filtering.
 */
export const QueryPersister = {
  /** Schedule a write; further calls inside the window are absorbed by the one already scheduled. */
  saveCache: (queryClient: QueryClient): void => {
    if (saveTimeout) return;
    saveTimeout = setTimeout(() => {
      saveTimeout = null;
      writeCache(queryClient);
    }, SAVE_THROTTLE_MS);
  },

  /** Write now (app going to background) and cancel any pending scheduled write. */
  flush: (queryClient: QueryClient): void => {
    if (saveTimeout) {
      clearTimeout(saveTimeout);
      saveTimeout = null;
    }
    writeCache(queryClient);
  },

  restoreCache: async (queryClient: QueryClient): Promise<void> => {
    try {
      const storedStr = await AsyncStorage.getItem(CACHE_KEY);
      if (!storedStr) return;

      const payload: PersistedQueryData = JSON.parse(storedStr);
      // Expire cache older than 12 hours
      if (Date.now() - payload.timestamp > 12 * 60 * 60 * 1000) {
        await AsyncStorage.removeItem(CACHE_KEY);
        return;
      }

      payload.queries.forEach(({ queryKey, data, updatedAt }) => {
        // Older snapshots have no per-query time; the save time is the newest it can be.
        const fetchedAt = updatedAt && updatedAt > 0 ? updatedAt : payload.timestamp;

        // Never overwrite data fetched after this snapshot (restore runs async at startup).
        const existingUpdatedAt = queryClient.getQueryState(queryKey)?.dataUpdatedAt ?? 0;
        if (existingUpdatedAt >= fetchedAt) return;

        // Stamp with the original fetch time so staleTime is measured from when the data was
        // actually fetched. Without this, restored data looks "fresh now" and is not refetched on mount.
        queryClient.setQueryData(queryKey, data, { updatedAt: fetchedAt });
      });
    } catch {
      AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
    }
  },

  clearCache: async (): Promise<void> => {
    // Drop any pending write so a logged-out session's data isn't written back after clearing
    if (saveTimeout) {
      clearTimeout(saveTimeout);
      saveTimeout = null;
    }
    try {
      await AsyncStorage.removeItem(CACHE_KEY);
    } catch {
      // Silently ignore
    }
  },
};
