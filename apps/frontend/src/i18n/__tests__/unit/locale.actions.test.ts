import { beforeEach, expect, test, vi } from 'vitest';
import { AppLocaleErrors } from '@literaclubs/shared';
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE_SECONDS } from '../../locales';

const cookieStore = vi.hoisted(() => ({ set: vi.fn() }));
const getSessionToken = vi.hoisted(() => vi.fn<() => Promise<string | null>>());
const authenticatedFetch = vi.hoisted(() => vi.fn());

vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));
vi.mock('@/shared/session/session', () => ({ getSessionToken }));
vi.mock('@/shared/api/authenticated-api.client', () => ({ authenticatedFetch }));

import { setLocale } from '../../locale.actions';

beforeEach(() => {
  cookieStore.set.mockReset();
  getSessionToken.mockReset();
  authenticatedFetch.mockReset();
});

test('rejects an unsupported locale without touching API or cookie', async () => {
  const result = await setLocale('fr-FR');

  expect(result).toEqual({ ok: false, errors: [AppLocaleErrors.INVALID_APP_LOCALE] });
  expect(authenticatedFetch).not.toHaveBeenCalled();
  expect(cookieStore.set).not.toHaveBeenCalled();
});

test('sets NEXT_LOCALE directly for anonymous visitors without calling the API', async () => {
  getSessionToken.mockResolvedValue(null);

  const result = await setLocale('pt-PT');

  expect(result).toEqual({ ok: true });
  expect(authenticatedFetch).not.toHaveBeenCalled();
  expect(cookieStore.set).toHaveBeenCalledWith(LOCALE_COOKIE, 'pt-BR', {
    path: '/',
    maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
    sameSite: 'lax',
  });
});

test('persists via PATCH /me/locale before updating NEXT_LOCALE when signed in', async () => {
  getSessionToken.mockResolvedValue('jwt-token');
  authenticatedFetch.mockResolvedValue(new Response(null, { status: 204 }));

  const result = await setLocale('es');

  expect(result).toEqual({ ok: true });
  expect(authenticatedFetch).toHaveBeenCalledWith('/me/locale', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ locale: 'es' }),
  });
  expect(cookieStore.set).toHaveBeenCalledWith(LOCALE_COOKIE, 'es', {
    path: '/',
    maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
    sameSite: 'lax',
  });
});

test('does not change NEXT_LOCALE when PATCH /me/locale fails', async () => {
  getSessionToken.mockResolvedValue('jwt-token');
  authenticatedFetch.mockResolvedValue(
    new Response(JSON.stringify({ message: ['UNEXPECTED_ERROR'] }), { status: 500 }),
  );

  const result = await setLocale('es');

  expect(result).toEqual({ ok: false, errors: ['DEFAULT_API_ERROR'] });
  expect(cookieStore.set).not.toHaveBeenCalled();
});

test('does not change NEXT_LOCALE on network failure when signed in', async () => {
  getSessionToken.mockResolvedValue('jwt-token');
  authenticatedFetch.mockRejectedValue(new Error('ECONNREFUSED'));

  const result = await setLocale('es');

  expect(result).toEqual({ ok: false, errors: ['DEFAULT_API_ERROR'] });
  expect(cookieStore.set).not.toHaveBeenCalled();
});
