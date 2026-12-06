import { beforeEach, expect, test, vi } from 'vitest';
import type { PlatformPermission } from '@literaclubs/shared';
import { fetchPlatformPermissions } from '@/modules/access/data/access-proxy-api.client';
import { establishSession } from '@/modules/account/data/establish-session';
import { signInAndResolveRouteAction } from '../../actions';

vi.mock('@/modules/account/data/establish-session', () => ({
  establishSession: vi.fn(),
}));

vi.mock('@/modules/access/data/access-proxy-api.client', () => ({
  fetchPlatformPermissions: vi.fn(),
}));

const mockEstablish = vi.mocked(establishSession);
const mockFetchPermissions = vi.mocked(fetchPlatformPermissions);

beforeEach(() => {
  mockEstablish.mockReset();
  mockFetchPermissions.mockReset();
});

test('returns /admin for an admin holding metrics.view and never exposes the token', async () => {
  mockEstablish.mockResolvedValue({ ok: true, token: 'secret-jwt' });
  mockFetchPermissions.mockResolvedValue(['metrics.view', 'roles.manage'] as PlatformPermission[]);

  const result = await signInAndResolveRouteAction({ email: 'ana@exemplo.com', password: 'secret', rememberMe: true });

  expect(result).toEqual({ ok: true, redirectTo: '/admin' });
  expect(mockEstablish).toHaveBeenCalledWith({ email: 'ana@exemplo.com', password: 'secret', rememberMe: true });
  expect(mockFetchPermissions).toHaveBeenCalledWith('secret-jwt');
  expect(JSON.stringify(result)).not.toContain('secret-jwt');
});

test('returns /admin/roles for an admin holding only roles.manage', async () => {
  mockEstablish.mockResolvedValue({ ok: true, token: 'secret-jwt' });
  mockFetchPermissions.mockResolvedValue(['roles.manage'] as PlatformPermission[]);

  expect(
    await signInAndResolveRouteAction({ email: 'ana@exemplo.com', password: 'secret', rememberMe: false }),
  ).toEqual({ ok: true, redirectTo: '/admin/roles' });
  expect(mockEstablish).toHaveBeenCalledWith({ email: 'ana@exemplo.com', password: 'secret', rememberMe: false });
});

test('returns /admin for an admin whose permissions have no built area yet', async () => {
  mockEstablish.mockResolvedValue({ ok: true, token: 'secret-jwt' });
  mockFetchPermissions.mockResolvedValue(['reports.review'] as PlatformPermission[]);

  expect(await signInAndResolveRouteAction({ email: 'ana@exemplo.com', password: 'secret', rememberMe: true })).toEqual(
    { ok: true, redirectTo: '/admin' },
  );
});

test('returns / for a regular reader or when /me/access fails', async () => {
  mockEstablish.mockResolvedValue({ ok: true, token: 'secret-jwt' });
  mockFetchPermissions.mockResolvedValue([]);
  expect(await signInAndResolveRouteAction({ email: 'ana@exemplo.com', password: 'secret', rememberMe: true })).toEqual(
    { ok: true, redirectTo: '/' },
  );

  mockFetchPermissions.mockResolvedValue(null);
  expect(await signInAndResolveRouteAction({ email: 'ana@exemplo.com', password: 'secret', rememberMe: true })).toEqual(
    { ok: true, redirectTo: '/' },
  );
});

test('returns errors without calling /me/access when establishSession fails', async () => {
  mockEstablish.mockResolvedValue({ ok: false, errors: ['INVALID_CREDENTIALS'] });

  const result = await signInAndResolveRouteAction({ email: 'ana@exemplo.com', password: 'wrong', rememberMe: true });

  expect(result).toEqual({ ok: false, errors: ['INVALID_CREDENTIALS'] });
  expect(mockFetchPermissions).not.toHaveBeenCalled();
});
