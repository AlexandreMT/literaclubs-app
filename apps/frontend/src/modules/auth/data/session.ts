import 'server-only';

import { cookies } from 'next/headers';
import { connection } from 'next/server';
import type { AuthenticatedUser } from '@literaclubs/shared';
import { decodeSessionToken, REMEMBER_COOKIE, SESSION_COOKIE, sessionCookieOptions } from './session-token';

/** The signed-in user read from the session cookie, or null when the cookie is missing, expired or unreadable. */
export async function getSessionUser(): Promise<AuthenticatedUser | null> {
  // Token expiry compares against the clock, which Cache Components only allows at request time.
  await connection();
  const cookieStore = await cookies();
  return decodeSessionToken(cookieStore.get(SESSION_COOKIE)?.value);
}

/** The raw JWT, only when `decodeSessionToken` accepts it. */
export async function getSessionToken(): Promise<string | null> {
  // Token expiry compares against the clock, which Cache Components only allows at request time.
  await connection();
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return token !== undefined && decodeSessionToken(token) !== null ? token : null;
}

/** Only in a Server Action or Route Handler (a Server Component render cannot write cookies). */
export async function setSessionCookie(token: string, rememberMe: boolean): Promise<void> {
  const cookieStore = await cookies();
  const options = sessionCookieOptions(rememberMe);
  cookieStore.set(SESSION_COOKIE, token, options);
  // Remembers the choice so a refreshed token keeps the same cookie lifetime.
  if (rememberMe) cookieStore.set(REMEMBER_COOKIE, '1', options);
  else cookieStore.delete(REMEMBER_COOKIE);
}

/** Whether the session was started with "remember me"; a missing cookie means no. */
export async function getRememberMe(): Promise<boolean> {
  const cookieStore = await cookies();
  return cookieStore.get(REMEMBER_COOKIE)?.value === '1';
}

/** Only in a Server Action or Route Handler (a Server Component render cannot write cookies). */
export async function deleteSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
  cookieStore.delete(REMEMBER_COOKIE);
}
