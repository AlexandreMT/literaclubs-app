'use server';

import { cookies } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { AppLocale, AppLocaleErrors } from '@literaclubs/shared';
import { authenticatedFetch } from '@/shared/api/authenticated-api.client';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getSessionToken } from '@/shared/session/session';
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE_SECONDS } from './locales';

export type SetLocaleResult = { ok: true } | { ok: false; errors: string[] };

const INTERNAL_ERROR_STATUS = 500;

async function readErrorCodes(response: Response): Promise<string[]> {
  if (response.status === INTERNAL_ERROR_STATUS) return [DEFAULT_API_ERROR];
  try {
    const body = (await response.json()) as { message?: unknown };
    if (Array.isArray(body?.message)) {
      const codes = body.message.filter((item): item is string => typeof item === 'string' && item.length > 0);
      if (codes.length > 0) return codes;
    }
  } catch {
    // Fall through to generic API error.
  }
  return [DEFAULT_API_ERROR];
}

export async function setLocale(locale: string): Promise<SetLocaleResult> {
  const parsed = AppLocale.tryCreate(locale);
  if (parsed.isFailure) {
    return { ok: false, errors: [AppLocaleErrors.INVALID_APP_LOCALE] };
  }

  const normalized = parsed.instance.value;
  const token = await getSessionToken();

  if (token !== null) {
    let response: Response;
    try {
      response = await authenticatedFetch('/me/locale', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: normalized }),
      });
    } catch (error: unknown) {
      unstable_rethrow(error);
      return { ok: false, errors: [DEFAULT_API_ERROR] };
    }

    if (!response.ok) {
      return { ok: false, errors: await readErrorCodes(response) };
    }
  }

  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE, normalized, {
    path: '/',
    maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
    sameSite: 'lax',
  });
  return { ok: true };
}
