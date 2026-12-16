import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from '@/proxy';
import { SESSION_COOKIE } from '@/shared/session/session-token';

const API = 'http://api.test/api/v1';
const fetchMock = vi.fn<typeof fetch>();

function tokenFor(sub: string): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: 'HS256' })}.${encode({ sub, name: 'Ana Souza', email: 'ana@exemplo.com', exp })}.sig`;
}

function requestFor(path: string, token: string | null = tokenFor('ana')): NextRequest {
  const request = new NextRequest(new URL(path, 'http://app.test'));
  if (token) request.cookies.set(SESSION_COOKIE, token);
  return request;
}

const answers = (platform: string[]) =>
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ platform, club: [] }), { status: 200 }));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('API_URL', API);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test('an /admin route the person cannot use is rewritten to a real 404, before anything renders', async () => {
  answers([]);
  const rolesResponse = await proxy(requestFor('/admin/roles'));
  expect(rolesResponse.headers.get('x-middleware-rewrite')).toMatch(/\/_admin-not-found$/);
  expect(fetchMock).toHaveBeenCalledWith(
    `${API}/me/access`,
    expect.objectContaining({ cache: 'no-store', headers: { Authorization: `Bearer ${tokenFor('ana')}` } }),
  );

  answers([]);
  expect((await proxy(requestFor('/admin'))).headers.get('x-middleware-rewrite')).toMatch(/\/_admin-not-found$/);

  answers(['metrics.view']);
  expect((await proxy(requestFor('/admin/roles'))).headers.get('x-middleware-rewrite')).toMatch(/\/_admin-not-found$/);
});

test('an /admin route the person can use goes on to the page', async () => {
  answers(['metrics.view', 'roles.manage']);
  const adminHome = await proxy(requestFor('/admin'));
  expect(adminHome.headers.get('x-middleware-rewrite')).toBeNull();
  expect(adminHome.headers.get('x-middleware-next')).toBe('1');

  answers(['metrics.view']);
  expect((await proxy(requestFor('/admin'))).headers.get('x-middleware-next')).toBe('1');

  answers(['reports.review']);
  expect((await proxy(requestFor('/admin'))).headers.get('x-middleware-next')).toBe('1');

  answers(['roles.manage']);
  const response = await proxy(requestFor('/admin/roles/people'));
  expect(response.headers.get('x-middleware-rewrite')).toBeNull();
  expect(response.headers.get('x-middleware-next')).toBe('1');
});

test('/admin answers a real redirect to /admin/roles when lacking metrics.view', async () => {
  answers(['roles.manage']);
  const response = await proxy(requestFor('/admin'));
  expect(response.status).toBe(307);
  expect(response.headers.get('location')).toBe('http://app.test/admin/roles');
});

test('when the permissions cannot be read on /admin*, the page decides (its layout shows the error)', async () => {
  fetchMock.mockResolvedValue(new Response('{}', { status: 500 }));
  expect((await proxy(requestFor('/admin/roles'))).headers.get('x-middleware-next')).toBe('1');
  fetchMock.mockRejectedValue(new TypeError('fetch failed'));
  expect((await proxy(requestFor('/admin/roles'))).headers.get('x-middleware-next')).toBe('1');
});

test('authenticated /sign-in and /sign-up redirect admins straight to their panel and readers to /', async () => {
  answers(['metrics.view', 'roles.manage']);
  const superAdmin = await proxy(requestFor('/sign-in'));
  expect(superAdmin.status).toBe(307);
  expect(superAdmin.headers.get('location')).toBe('http://app.test/admin');

  answers(['roles.manage']);
  const rolesOnly = await proxy(requestFor('/sign-in'));
  expect(rolesOnly.status).toBe(307);
  expect(rolesOnly.headers.get('location')).toBe('http://app.test/admin/roles');

  answers(['reports.review']);
  const moderator = await proxy(requestFor('/sign-up'));
  expect(moderator.status).toBe(307);
  expect(moderator.headers.get('location')).toBe('http://app.test/admin');

  answers([]);
  const readerSignIn = await proxy(requestFor('/sign-in'));
  expect(readerSignIn.status).toBe(307);
  expect(readerSignIn.headers.get('location')).toBe('http://app.test/');

  answers([]);
  const readerSignUp = await proxy(requestFor('/sign-up'));
  expect(readerSignUp.status).toBe(307);
  expect(readerSignUp.headers.get('location')).toBe('http://app.test/');
});

test('authenticated /sign-in falls back to / when /me/access fails', async () => {
  fetchMock.mockResolvedValue(new Response('{}', { status: 500 }));
  const serverError = await proxy(requestFor('/sign-in'));
  expect(serverError.status).toBe(307);
  expect(serverError.headers.get('location')).toBe('http://app.test/');

  fetchMock.mockRejectedValue(new TypeError('fetch failed'));
  const networkError = await proxy(requestFor('/sign-up'));
  expect(networkError.status).toBe(307);
  expect(networkError.headers.get('location')).toBe('http://app.test/');
});

test('non-admin non-auth routes (including /) and visitors without a session never ask for the permissions', async () => {
  expect((await proxy(requestFor('/'))).headers.get('x-middleware-next')).toBe('1');
  expect((await proxy(requestFor('/clubs'))).headers.get('x-middleware-next')).toBe('1');
  expect((await proxy(requestFor('/sign-in', null))).headers.get('x-middleware-next')).toBe('1');
  expect((await proxy(requestFor('/admin', null))).status).toBe(307);
  expect(fetchMock).not.toHaveBeenCalled();
});

test('the proxy lets a signed-out visitor open /confirm-email', async () => {
  const response = await proxy(requestFor('/confirm-email?token=abc', null));
  expect(response.headers.get('x-middleware-next')).toBe('1');
  expect(fetchMock).not.toHaveBeenCalled();
});

test('an unreadable session cookie is deleted together with lc_remember', async () => {
  const response = await proxy(requestFor('/sign-in', 'garbage'));
  const cleared = response.headers.get('set-cookie') ?? '';
  expect(cleared).toContain('lc_session=;');
  expect(cleared).toContain('lc_remember=;');
});

test('a club address (one segment under /clubs, not reserved) opens without a session', async () => {
  const response = await proxy(requestFor('/clubs/sertoes-e-veredas', null));
  expect(response.headers.get('x-middleware-next')).toBe('1');
  expect(fetchMock).not.toHaveBeenCalled();
});

test('reserved segments and deeper /clubs paths still require a session', async () => {
  for (const path of ['/clubs/new', '/clubs/new/cover', '/clubs/drafts', '/clubs/a/b']) {
    const response = await proxy(requestFor(path, null));
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://app.test/sign-in');
  }
});

test('a club reading page opens without a session, but its tools and anything deeper need one', async () => {
  const open = await proxy(requestFor('/clubs/leitores/readings/memorias-postumas', null));
  expect(open.headers.get('x-middleware-next')).toBe('1');
  expect(
    (await proxy(requestFor('/clubs/leitores/readings/memorias-postumas/', null))).headers.get('x-middleware-next'),
  ).toBe('1');

  for (const path of [
    '/clubs/leitores/readings/new',
    '/clubs/leitores/readings/current',
    '/clubs/leitores/readings/x/materials',
    '/clubs/leitores/readings/x/materials/m1/download',
    '/clubs/new/readings/x',
    '/clubs/leitores/readings',
  ]) {
    const response = await proxy(requestFor(path, null));
    expect(response.headers.get('location'), path).toBe('http://app.test/sign-in');
  }
});
