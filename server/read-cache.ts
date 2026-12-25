/**
 * Lightweight process-local TTL + single-flight read cache for public read endpoints.
 *
 * Guarantees:
 * - Never cache personalized responses. Public anonymous data uses public
 *   keys; the only admin entries allowed are non-personalized aggregate
 *   dashboard components under "admin:" keys, invalidated on admin writes
 *   and only ever served behind staff auth + RBAC section filtering.
 * - Single-flight deduplication prevents thundering-herd DB queries on cold starts.
 * - Generation/epoch check ensures a slow in-flight read started before a write/invalidation
 *   never writes stale data back into the cache after invalidation.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  createdAt: number;
}

const MAX_CACHE_ENTRIES = 500;

const entries = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();
const prefixInvalidationEpochs = new Map<string, number>();

let mutationEpoch = 0;
let globalClearEpoch = 0;

function matchesPrefix(key: string, prefix: string): boolean {
  return key === prefix || key.startsWith(prefix);
}

function wasInvalidatedSince(key: string, startEpoch: number): boolean {
  if (globalClearEpoch > startEpoch) return true;
  for (const [prefix, invEpoch] of prefixInvalidationEpochs.entries()) {
    if (invEpoch > startEpoch && matchesPrefix(key, prefix)) {
      return true;
    }
  }
  return false;
}

function evictOverflowEntries(now: number): void {
  if (entries.size < MAX_CACHE_ENTRIES) return;
  for (const [k, entry] of entries.entries()) {
    if (entry.expiresAt <= now) {
      entries.delete(k);
    }
  }
  while (entries.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = entries.keys().next().value;
    if (oldestKey === undefined) break;
    entries.delete(oldestKey);
  }
}

export async function getCachedOrLoad<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  options?: { shouldCache?: (value: T) => boolean },
): Promise<T> {
  const now = Date.now();
  const cached = entries.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value as T;
  }
  if (cached) {
    entries.delete(key);
  }

  const pending = inFlight.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const startEpoch = mutationEpoch;
  let loadPromise!: Promise<T>;
  loadPromise = (async () => {
    try {
      const value = await loader();
      const cacheAllowed = options?.shouldCache ? options.shouldCache(value) : true;
      if (cacheAllowed && !wasInvalidatedSince(key, startEpoch) && ttlMs > 0) {
        const writeTime = Date.now();
        evictOverflowEntries(writeTime);
        entries.set(key, {
          value,
          expiresAt: writeTime + ttlMs,
          createdAt: writeTime,
        });
      }
      return value;
    } finally {
      if (inFlight.get(key) === loadPromise) {
        inFlight.delete(key);
      }
    }
  })();

  inFlight.set(key, loadPromise);
  return loadPromise;
}

export function invalidateReadCache(...prefixes: string[]): void {
  if (prefixes.length === 0) return;
  mutationEpoch += 1;
  const epoch = mutationEpoch;

  for (const prefix of prefixes) {
    if (!prefix) continue;
    prefixInvalidationEpochs.set(prefix, epoch);
    for (const key of entries.keys()) {
      if (matchesPrefix(key, prefix)) {
        entries.delete(key);
      }
    }
    for (const key of inFlight.keys()) {
      if (matchesPrefix(key, prefix)) {
        inFlight.delete(key);
      }
    }
  }
}

export function clearAllReadCaches(): void {
  mutationEpoch += 1;
  globalClearEpoch = mutationEpoch;
  entries.clear();
  inFlight.clear();
  prefixInvalidationEpochs.clear();
}

export function getReadCacheStats(): {
  entryCount: number;
  inFlightCount: number;
  mutationEpoch: number;
} {
  return {
    entryCount: entries.size,
    inFlightCount: inFlight.size,
    mutationEpoch,
  };
}
