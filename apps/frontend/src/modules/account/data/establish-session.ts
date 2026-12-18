import 'server-only';

import { cookies } from 'next/headers';
import { AppLocale } from '@literaclubs/shared';
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE_SECONDS } from '@/i18n/locales';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { setSessionCookie } from '@/shared/session/session';
import { decodeSessionToken } from '@/shared/session/session-token';
import { signInRequest } from './auth-api.client';

export type EstablishSessionInput = { email: string; password: string; rememberMe: boolean };
export type EstablishSessionResult = { ok: true; token: string } | { ok: false; errors: string[] };

/**
 * Server-only helper (never a Server Action, never re-exported from a barrel): authenticates, validates the JWT,
 * writes the HttpOnly session cookie, and returns the token strictly to server-side callers
 * (`app/(public)/sign-in/actions.ts`), which must never pass it on to the browser.
 */
export async function establishSession(input: EstablishSessionInput): Promise<EstablishSessionResult> {
  const result = await signInRequest({ email: input.email, password: input.password });
  if (!result.ok) return { ok: false, errors: result.errors };

  // A token the proxy would refuse would leave the user bouncing back to /sign-in.
  if (decodeSessionToken(result.data.accessToken) === null) return { ok: false, errors: [DEFAULT_API_ERROR] };

  await setSessionCookie(result.data.accessToken, input.rememberMe === true);
  const parsedLocale = AppLocale.tryCreate(result.data.user.locale);
  if (parsedLocale.isOk) {
    const cookieStore = await cookies();
    cookieStore.set(LOCALE_COOKIE, parsedLocale.instance.value, {
      path: '/',
      maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
      sameSite: 'lax',
    });
  }
  return { ok: true, token: result.data.accessToken };
}
