/**
 * Secure Web Crypto utilities for Office-Issued Member Username & Password authentication.
 * Passwords are NEVER stored in plaintext; a 256-bit PBKDF2-HMAC-SHA256 key is derived
 * client-side using a domain-separated salt bound to the normalized username.
 */

const AUTH_SALT_PREFIX = 'bole-fgbc-office-auth-v1:';
const PBKDF2_ITERATIONS = 120000;

export const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase().replace(/\s+/g, '');
}

export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(normalizeUsername(username));
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function deriveMemberLoginKey(
  username: string,
  password: string
): Promise<string> {
  const normalizedUser = normalizeUsername(username);
  const enc = new TextEncoder();

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const saltBytes = enc.encode(`${AUTH_SALT_PREFIX}${normalizedUser}`);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return bytesToHex(new Uint8Array(derivedBits));
}

export function generateMemberDocId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return `m_${bytesToHex(bytes)}`;
}

export function generateOfficePassword(length = 8): string {
  // Unambiguous uppercase, lowercase, and digits for easy reading on printed slips
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function suggestUsername(fullName: string, badgeSuffix: string): string {
  const latin = fullName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .join('.');
  const base = latin.length >= 3 ? latin.slice(0, 22) : 'member';
  return `${base}.${badgeSuffix}`.replace(/[^a-z0-9._-]/g, '').slice(0, 32);
}
