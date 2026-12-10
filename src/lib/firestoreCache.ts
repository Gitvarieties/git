import firebaseConfig from '../../firebase-applet-config.json';

export const FIRESTORE_PRICING_URL =
  'https://firebase.google.com/pricing#cloud-firestore';

export const FIRESTORE_QUOTA_UPGRADE_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

export const FIRESTORE_QUOTA_EVENT = 'git-varieties-firestore-quota';

const QUOTA_COOLDOWN_KEY = 'git_varieties_fs_quota_until';
const QUOTA_COOLDOWN_MS = 5 * 60 * 1000;

interface CacheEnvelope<T> {
  ts: number;
  data: T;
}

const memoryCache = new Map<string, CacheEnvelope<unknown>>();
let memoryQuotaUntil = 0;

export function isFirestoreQuotaError(error: unknown): boolean {
  if (!error) return false;
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '').toLowerCase()
      : '';
  if (code === 'resource-exhausted') return true;

  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
      ? error
      : JSON.stringify(error);
  return /quota limit exceeded|quota exceeded|free daily (?:read|write) units|resource-exhausted/i.test(
    msg
  );
}

export function isQuotaCooldownActive(): boolean {
  const now = Date.now();
  if (memoryQuotaUntil > now) return true;
  try {
    if (typeof window !== 'undefined') {
      const raw = window.sessionStorage.getItem(QUOTA_COOLDOWN_KEY);
      if (raw) {
        const until = Number(raw);
        if (Number.isFinite(until) && until > now) {
          memoryQuotaUntil = until;
          return true;
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
  return false;
}

export function markQuotaCooldown(): void {
  const until = Date.now() + QUOTA_COOLDOWN_MS;
  memoryQuotaUntil = until;
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(QUOTA_COOLDOWN_KEY, String(until));
      window.dispatchEvent(
        new CustomEvent(FIRESTORE_QUOTA_EVENT, { detail: { active: true } })
      );
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearQuotaCooldown(): void {
  memoryQuotaUntil = 0;
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(QUOTA_COOLDOWN_KEY);
      window.dispatchEvent(
        new CustomEvent(FIRESTORE_QUOTA_EVENT, { detail: { active: false } })
      );
    }
  } catch {
    // Ignore storage errors
  }
}

export function readCachedEntry<T>(
  key: string,
  maxAgeMs: number,
  allowStale = false
): T | null {
  const now = Date.now();
  const mem = memoryCache.get(key) as CacheEnvelope<T> | undefined;
  if (mem && (allowStale || now - mem.ts <= maxAgeMs)) {
    return mem.data;
  }
  try {
    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEnvelope<T>;
        if (parsed && typeof parsed.ts === 'number' && 'data' in parsed) {
          memoryCache.set(key, parsed);
          if (allowStale || now - parsed.ts <= maxAgeMs) {
            return parsed.data;
          }
        }
      }
    }
  } catch {
    // Ignore malformed cache
  }
  return null;
}

export function writeCachedEntry<T>(key: string, data: T): void {
  const envelope: CacheEnvelope<T> = { ts: Date.now(), data };
  memoryCache.set(key, envelope);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, JSON.stringify(envelope));
    }
  } catch {
    // Ignore localStorage quota overflow (in-memory cache remains active)
  }
}

export function invalidateCachedEntry(key: string): void {
  memoryCache.delete(key);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}
