import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from '@/proxy';
import { SESSION_COOKIE } from '@/modules/auth/data/session-token';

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
  const response = await proxy(requestFor('/admin/roles'));
  expect(response.headers.get('x-middleware-rewrite')).toMatch(/\/_admin-not-found$/);
  expect(fetchMock).toHaveBeenCalledWith(
    `${API}/me/access`,
    expect.objectContaining({ cache: 'no-store', headers: { Authorization: `Bearer ${tokenFor('ana')}` } }),
  );
});

test('an /admin route the person can use goes on to the page', async () => {
  answers(['roles.manage']);
  const response = await proxy(requestFor('/admin/roles/people'));
  expect(response.headers.get('x-middleware-rewrite')).toBeNull();
  expect(response.headers.get('x-middleware-next')).toBe('1');
});

test('/admin answers a real redirect to the first area the person can use', async () => {
  answers(['roles.manage']);
  const response = await proxy(requestFor('/admin'));
  expect(response.status).toBe(307);
  expect(response.headers.get('location')).toBe('http://app.test/admin/roles');
});

test('when the permissions cannot be read, the page decides (its layout shows the error)', async () => {
  fetchMock.mockResolvedValue(new Response('{}', { status: 500 }));
  expect((await proxy(requestFor('/admin/roles'))).headers.get('x-middleware-next')).toBe('1');
  fetchMock.mockRejectedValue(new TypeError('fetch failed'));
  expect((await proxy(requestFor('/admin/roles'))).headers.get('x-middleware-next')).toBe('1');
});

test('other routes and visitors without a session never ask for the permissions', async () => {
  await proxy(requestFor('/dashboard'));
  expect((await proxy(requestFor('/admin', null))).status).toBe(307);
  expect(fetchMock).not.toHaveBeenCalled();
});
