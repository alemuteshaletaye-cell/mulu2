import { useEffect, useState } from 'react';
import { toMillis } from '../hooks/useAppNotifications';

/**
 * Tiered message retention windows by weight to keep Firestore free-tier lean
 * and prevent stale temporary messages from piling up.
 */
export const RETENTION_MS = {
  /** Quick fellowship group chat messages: 30 minutes */
  groupChat: 30 * 60 * 1000,
  /** Private 1-to-1 chat messages: 2 hours */
  directChat: 2 * 60 * 60 * 1000,
  /** Congregational & private prayer requests: 24 hours */
  prayer: 24 * 60 * 60 * 1000,
  /** Department announcements & fellowship notes: 24 hours */
  departmentMessage: 24 * 60 * 60 * 1000,
  /** Direct pastoral follow-up inbox messages: 24 hours */
  directMessage: 24 * 60 * 60 * 1000,
} as const;

export function isExpired(createdAt: unknown, ttlMs: number, now = Date.now()): boolean {
  const ts = toMillis(createdAt);
  // Pending serverTimestamp() writes have ts === 0 briefly; never hide brand-new items.
  if (ts <= 0) return false;
  return now - ts >= ttlMs;
}

export function formatRemainingTime(createdAt: unknown, ttlMs: number, now = Date.now()): string {
  const ts = toMillis(createdAt);
  if (ts <= 0) return 'አሁን';
  const remainingMs = ts + ttlMs - now;
  if (remainingMs <= 0) return 'ጊዜው አልፏል';
  const totalMin = Math.ceil(remainingMs / 60000);
  if (totalMin < 60) {
    return `${totalMin} ደቂቃ ቀርቷል`;
  }
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins > 0 ? `${hours} ሰዓት ${mins} ደቂቃ` : `${hours} ሰዓት ቀርቷል`;
}

/**
 * Lightweight periodic clock tick for live message expiry filtering and countdown labels.
 */
export function useNowTick(intervalMs = 60000): number {
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
