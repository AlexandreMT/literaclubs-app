import type { AuthenticatedUser } from '@literaclubs/shared';

// Pure session helpers: no Next.js imports, so both `proxy.ts` and the server code can use them.

export const SESSION_COOKIE = 'lc_session';
export const REMEMBER_COOKIE = 'lc_remember';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export type SessionCookieOptions = {
  httpOnly: true;
  secure: boolean;
  sameSite: 'lax';
  path: '/';
  maxAge?: number;
};

const MS_PER_SECOND = 1000;

/**
 * Reads the JWT payload without checking the signature (the backend, which holds the secret,
 * authorizes every call). Returns null for anything that is not a well-formed, unexpired token
 * carrying `sub`, `name` and `email`; never throws.
 */
export function decodeSessionToken(token: string | undefined, nowMs: number = Date.now()): AuthenticatedUser | null {
  if (typeof token !== 'string') return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const payload = parsePayload(parts[1]);
  if (payload === null) return null;

  const { sub, name, email, exp } = payload;
  if (typeof sub !== 'string' || typeof name !== 'string' || typeof email !== 'string') return null;
  if (typeof exp !== 'number' || !Number.isFinite(exp) || exp * MS_PER_SECOND <= nowMs) return null;

  return { id: sub, name, email };
}

/** With `rememberMe` the cookie lasts as long as the JWT; without it, it is a browser-session cookie. */
export function sessionCookieOptions(rememberMe: boolean): SessionCookieOptions {
  const options: SessionCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  };

  return rememberMe ? { ...options, maxAge: SESSION_MAX_AGE_SECONDS } : options;
}

function parsePayload(segment: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(decodeBase64Url(segment));
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

// `atob` and `TextDecoder` exist in every runtime the proxy and the server can use.
function decodeBase64Url(segment: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) throw new Error('Not base64url');

  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));

  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
