import { beforeEach, expect, test, vi } from 'vitest';
import type { PlatformPermission } from '@literaclubs/shared';
import { fetchPlatformPermissions } from '@/modules/access/data/access-proxy-api.client';
import { signInRequest } from '../../data/auth-api.client';
import { signInAction, signOutAction } from '../../data/auth.actions';
import { deleteSessionCookie, setSessionCookie } from '../../data/session';

vi.mock('../../data/auth-api.client', () => ({
  signInRequest: vi.fn(),
  signUpRequest: vi.fn(),
}));

vi.mock('../../data/session', () => ({
  setSessionCookie: vi.fn(),
  deleteSessionCookie: vi.fn(),
}));

vi.mock('@/modules/access/data/access-proxy-api.client', () => ({
  fetchPlatformPermissions: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  redirect: vi.fn((href: string): never => {
    throw new Error(`NEXT_REDIRECT ${href}`);
  }),
}));

const mockSignIn = vi.mocked(signInRequest);
const mockSetCookie = vi.mocked(setSessionCookie);
const mockFetchPermissions = vi.mocked(fetchPlatformPermissions);

function tokenFor(sub: string): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: 'HS256' })}.${encode({ sub, name: 'Ana Souza', email: 'ana@exemplo.com', exp })}.sig`;
}

const user = { id: 'u-1', name: 'Ana Souza', email: 'ana@exemplo.com' };

beforeEach(() => {
  mockSignIn.mockReset();
  mockSetCookie.mockReset();
  mockFetchPermissions.mockReset();
});

test('returns /admin for an admin holding metrics.view, sets the HttpOnly cookie and never exposes the token', async () => {
  const token = tokenFor('u-1');
  mockSignIn.mockResolvedValue({ ok: true, data: { accessToken: token, user } });
  mockFetchPermissions.mockResolvedValue(['metrics.view', 'roles.manage'] as PlatformPermission[]);

  const result = await signInAction({ email: 'ana@exemplo.com', password: 'secret', rememberMe: true });

  expect(result).toEqual({ ok: true, redirectTo: '/admin' });
  expect(mockSetCookie).toHaveBeenCalledWith(token, true);
  expect(mockFetchPermissions).toHaveBeenCalledWith(token);
  expect(JSON.stringify(result)).not.toContain(token);
});

test('returns /admin/roles for an admin holding only roles.manage', async () => {
  const token = tokenFor('u-1');
  mockSignIn.mockResolvedValue({ ok: true, data: { accessToken: token, user } });
  mockFetchPermissions.mockResolvedValue(['roles.manage'] as PlatformPermission[]);

  const result = await signInAction({ email: 'ana@exemplo.com', password: 'secret', rememberMe: false });

  expect(result).toEqual({ ok: true, redirectTo: '/admin/roles' });
  expect(mockSetCookie).toHaveBeenCalledWith(token, false);
});

test('returns /admin for an admin whose permissions have no built area yet', async () => {
  const token = tokenFor('u-1');
  mockSignIn.mockResolvedValue({ ok: true, data: { accessToken: token, user } });
  mockFetchPermissions.mockResolvedValue(['reports.review'] as PlatformPermission[]);

  expect(await signInAction({ email: 'ana@exemplo.com', password: 'secret', rememberMe: true })).toEqual({
    ok: true,
    redirectTo: '/admin',
  });
});

test('returns / for a regular reader without platform permissions', async () => {
  const token = tokenFor('u-1');
  mockSignIn.mockResolvedValue({ ok: true, data: { accessToken: token, user } });
  mockFetchPermissions.mockResolvedValue([]);

  expect(await signInAction({ email: 'ana@exemplo.com', password: 'secret', rememberMe: true })).toEqual({
    ok: true,
    redirectTo: '/',
  });
});

test('falls back to / and still sets the cookie when /me/access fails', async () => {
  const token = tokenFor('u-1');
  mockSignIn.mockResolvedValue({ ok: true, data: { accessToken: token, user } });
  mockFetchPermissions.mockResolvedValue(null);

  const result = await signInAction({ email: 'ana@exemplo.com', password: 'secret', rememberMe: true });

  expect(result).toEqual({ ok: true, redirectTo: '/' });
  expect(mockSetCookie).toHaveBeenCalledWith(token, true);
});

test('returns errors without setting the cookie when signInRequest fails', async () => {
  mockSignIn.mockResolvedValue({ ok: false, status: 401, errors: ['INVALID_CREDENTIALS'], details: [] });

  const result = await signInAction({ email: 'ana@exemplo.com', password: 'wrong', rememberMe: true });

  expect(result).toEqual({ ok: false, errors: ['INVALID_CREDENTIALS'] });
  expect(mockSetCookie).not.toHaveBeenCalled();
  expect(mockFetchPermissions).not.toHaveBeenCalled();
});

test('returns DEFAULT_API_ERROR without setting the cookie when the token is malformed', async () => {
  mockSignIn.mockResolvedValue({ ok: true, data: { accessToken: 'not-a-jwt', user } });

  const result = await signInAction({ email: 'ana@exemplo.com', password: 'secret', rememberMe: true });

  expect(result).toEqual({ ok: false, errors: ['DEFAULT_API_ERROR'] });
  expect(mockSetCookie).not.toHaveBeenCalled();
  expect(mockFetchPermissions).not.toHaveBeenCalled();
});

test('sign-out deletes the session cookies and goes to /sign-in', async () => {
  await expect(signOutAction()).rejects.toThrow('NEXT_REDIRECT /sign-in');
  expect(vi.mocked(deleteSessionCookie)).toHaveBeenCalled();
});
