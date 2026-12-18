import { beforeEach, expect, test, vi } from 'vitest';
import { setSessionCookie } from '@/shared/session/session';
import { signInRequest } from '../../data/auth-api.client';
import { establishSession } from '../../data/establish-session';

vi.mock('next/headers', () => ({
  cookies: async () => ({ set: vi.fn() }),
}));

vi.mock('../../data/auth-api.client', () => ({
  signInRequest: vi.fn(),
}));

vi.mock('@/shared/session/session', () => ({
  setSessionCookie: vi.fn(),
}));

const mockSignIn = vi.mocked(signInRequest);
const mockSetCookie = vi.mocked(setSessionCookie);

function tokenFor(sub: string): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: 'HS256' })}.${encode({ sub, name: 'Ana Souza', email: 'ana@exemplo.com', exp })}.sig`;
}

const user = { id: 'u-1', name: 'Ana Souza', email: 'ana@exemplo.com', locale: 'pt-BR' as const };

beforeEach(() => {
  mockSignIn.mockReset();
  mockSetCookie.mockReset();
});

test('validates the token, writes the HttpOnly cookie with remember me and returns the token to the server caller', async () => {
  const token = tokenFor('u-1');
  mockSignIn.mockResolvedValue({ ok: true, data: { accessToken: token, user } });

  const result = await establishSession({ email: 'ana@exemplo.com', password: 'secret', rememberMe: true });

  expect(result).toEqual({ ok: true, token });
  expect(mockSignIn).toHaveBeenCalledWith({ email: 'ana@exemplo.com', password: 'secret' });
  expect(mockSetCookie).toHaveBeenCalledWith(token, true);
});

test('without remember me the cookie is a browser-session cookie', async () => {
  const token = tokenFor('u-1');
  mockSignIn.mockResolvedValue({ ok: true, data: { accessToken: token, user } });

  await establishSession({ email: 'ana@exemplo.com', password: 'secret', rememberMe: false });

  expect(mockSetCookie).toHaveBeenCalledWith(token, false);
});

test('passes the error codes through without setting the cookie when signInRequest fails', async () => {
  mockSignIn.mockResolvedValue({ ok: false, status: 401, errors: ['INVALID_CREDENTIALS'], details: [] });

  const result = await establishSession({ email: 'ana@exemplo.com', password: 'wrong', rememberMe: true });

  expect(result).toEqual({ ok: false, errors: ['INVALID_CREDENTIALS'] });
  expect(mockSetCookie).not.toHaveBeenCalled();
});

test('returns DEFAULT_API_ERROR without setting the cookie when the token is malformed', async () => {
  mockSignIn.mockResolvedValue({ ok: true, data: { accessToken: 'not-a-jwt', user } });

  const result = await establishSession({ email: 'ana@exemplo.com', password: 'secret', rememberMe: true });

  expect(result).toEqual({ ok: false, errors: ['DEFAULT_API_ERROR'] });
  expect(mockSetCookie).not.toHaveBeenCalled();
});
