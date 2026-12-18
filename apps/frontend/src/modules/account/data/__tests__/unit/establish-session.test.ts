import { beforeEach, expect, test, vi } from 'vitest';
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE_SECONDS } from '@/i18n/locales';

const cookieStore = vi.hoisted(() => ({ set: vi.fn() }));
const signInRequest = vi.hoisted(() => vi.fn());
const setSessionCookie = vi.hoisted(() => vi.fn());
const decodeSessionToken = vi.hoisted(() => vi.fn());

vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));
vi.mock('../../auth-api.client', () => ({ signInRequest }));
vi.mock('@/shared/session/session', () => ({ setSessionCookie }));
vi.mock('@/shared/session/session-token', () => ({ decodeSessionToken }));

import { establishSession } from '../../establish-session';

beforeEach(() => {
  cookieStore.set.mockReset();
  signInRequest.mockReset();
  setSessionCookie.mockReset();
  decodeSessionToken.mockReset();
});

test('syncs NEXT_LOCALE cookie with the signed-in account locale', async () => {
  signInRequest.mockResolvedValue({
    ok: true,
    data: {
      accessToken: 'valid.jwt.token',
      user: { id: 'u1', name: 'Ana Souza', email: 'ana@exemplo.com', locale: 'es' },
    },
  });
  decodeSessionToken.mockReturnValue({ id: 'u1', name: 'Ana Souza', email: 'ana@exemplo.com' });

  const result = await establishSession({ email: 'ana@exemplo.com', password: '#Senha123', rememberMe: true });

  expect(result).toEqual({ ok: true, token: 'valid.jwt.token' });
  expect(setSessionCookie).toHaveBeenCalledWith('valid.jwt.token', true);
  expect(cookieStore.set).toHaveBeenCalledWith(LOCALE_COOKIE, 'es', {
    path: '/',
    maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
    sameSite: 'lax',
  });
});
