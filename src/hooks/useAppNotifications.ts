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
  const [seenAt, setSeenAt] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem(storageKey) || '0');
      return Number.isFinite(raw) && raw >= 0 ? raw : 0;
    } catch {
      return 0;
    }
  });

  const markSeen = useCallback(
    (ts?: number) => {
      const next = Math.max(seenAt, ts ?? Date.now());
      setSeenAt(next);
      try {
        localStorage.setItem(storageKey, String(next));
      } catch {
        // ignore storage errors
      }
    },
    [seenAt, storageKey]
  );

  return [seenAt, markSeen];
}
