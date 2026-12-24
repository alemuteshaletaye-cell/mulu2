import { useCallback, useEffect, useState } from 'react';

const BASE_TITLE = 'ኢትዮጵያ ሙሉ ወንጌል አማኞች የቦሌ አጥቢያ';

export function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object' && ts !== null) {
    if ('toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
      try {
        return (ts as { toMillis: () => number }).toMillis();
      } catch {
        return 0;
      }
    }
    if ('seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
      return (ts as { seconds: number }).seconds * 1000;
    }
  }
  return 0;
}

/**
 * Updates the installed PWA app icon badge (Badging API when supported by OS/browser)
 * and document.title prefix `(N) ...` as a universal fallback.
 */
export function useAppIconBadge(count: number) {
  useEffect(() => {
    const safeCount = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
    try {
      const nav = navigator as Navigator & {
        setAppBadge?: (val?: number) => Promise<void>;
        clearAppBadge?: () => Promise<void>;
      };
      if (safeCount > 0) {
        if (typeof nav.setAppBadge === 'function') {
          nav.setAppBadge(safeCount).catch(() => {});
        }
        document.title = `(${safeCount > 99 ? '99+' : safeCount}) ${BASE_TITLE}`;
      } else {
        if (typeof nav.clearAppBadge === 'function') {
          nav.clearAppBadge().catch(() => {});
        }
        document.title = BASE_TITLE;
      }
    } catch {
      // ignore unsupported environments
    }
  }, [count]);
}

/**
 * Lightweight localStorage-backed last-seen timestamp tracker so users see
 * accurate numeric unread badges for Pastor posts, department feeds, prayers, etc.
 */
export function useSeenTimestamp(storageKey: string): [number, (ts?: number) => void] {
  const readKey = (key: string): number => {
    try {
      const raw = Number(localStorage.getItem(key) || '0');
      return Number.isFinite(raw) && raw >= 0 ? raw : 0;
    } catch {
      return 0;
    }
  };

  const [seenAt, setSeenAt] = useState<number>(() => readKey(storageKey));

  useEffect(() => {
    setSeenAt(readKey(storageKey));
  }, [storageKey]);

  const markSeen = useCallback(
    (ts?: number) => {
      const candidate = Math.max(Date.now(), typeof ts === 'number' && Number.isFinite(ts) ? ts + 1 : 0);
      setSeenAt((prev) => {
        const stored = readKey(storageKey);
        const next = Math.max(prev, stored, candidate);
        if (next === prev && stored === next) return prev;
        try {
          localStorage.setItem(storageKey, String(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    },
    [storageKey]
  );

  return [seenAt, markSeen];
}
