import { useEffect, useState } from 'react';
import { toMillis } from '../hooks/useAppNotifications';

/**
 * Retention windows set to 1 year (365 days) paired with 20-at-a-time pagination
 * to preserve church history while staying inside Firestore free-tier limits.
 */
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export const RETENTION_MS = {
  /** Fellowship group chat messages: 1 year */
  groupChat: ONE_YEAR_MS,
  /** Private 1-to-1 chat messages: 1 year */
  directChat: ONE_YEAR_MS,
  /** Congregational & private prayer requests: 1 year */
  prayer: ONE_YEAR_MS,
  /** Department announcements & fellowship notes: 1 year */
  departmentMessage: ONE_YEAR_MS,
  /** Direct pastoral follow-up inbox messages: 1 year */
  directMessage: ONE_YEAR_MS,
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
  const totalHours = Math.floor(totalMin / 60);
  if (totalHours < 24) {
    const mins = totalMin % 60;
    return mins > 0 ? `${totalHours} ሰዓት ${mins} ደቂቃ` : `${totalHours} ሰዓት ቀርቷል`;
  }
  const totalDays = Math.floor(totalHours / 24);
  if (totalDays < 30) {
    return `${totalDays} ቀን ቀርቷል`;
  }
  const months = Math.floor(totalDays / 30);
  return `${months} ወር ቀርቷል`;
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
