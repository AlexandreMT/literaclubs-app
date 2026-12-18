import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { TIME_ZONE_COOKIE, TIME_ZONE_HEADER } from '../../api.constant';

const cookieStore = vi.hoisted(() => ({ get: vi.fn() }));
const getLocale = vi.hoisted(() => vi.fn<() => Promise<string>>());
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));
vi.mock('next-intl/server', () => ({ getLocale }));
vi.mock('@/shared/session/session', () => ({ getSessionToken: async (): Promise<string> => 'session-token' }));

import { authenticatedFetch, optionalAuthenticatedJson, postPublicJson } from '../../authenticated-api.client';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  cookieStore.get.mockReset();
  getLocale.mockReset();
  getLocale.mockResolvedValue('en');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('API_URL', 'http://api.test/api/v1');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test('authenticatedFetch forwards the decoded lc_tz cookie as X-Time-Zone', async () => {
  cookieStore.get.mockImplementation((name: string) =>
    name === TIME_ZONE_COOKIE ? { value: encodeURIComponent('America/New_York') } : undefined,
  );
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));

  await authenticatedFetch('/library');

  const [, init] = fetchMock.mock.lastCall ?? [];
  const headers = new Headers(init?.headers);
  expect(headers.get('Authorization')).toBe('Bearer session-token');
  expect(headers.get(TIME_ZONE_HEADER)).toBe('America/New_York');
});

test('authenticatedFetch omits X-Time-Zone when the cookie is absent and keeps an explicit caller header', async () => {
  cookieStore.get.mockReturnValue(undefined);
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));

  await authenticatedFetch('/library');
  const firstHeaders = new Headers(fetchMock.mock.lastCall?.[1]?.headers);
  expect(firstHeaders.has(TIME_ZONE_HEADER)).toBe(false);

  cookieStore.get.mockReturnValue({ value: 'America/Sao_Paulo' });
  await authenticatedFetch('/library', { headers: { [TIME_ZONE_HEADER]: 'Asia/Tokyo' } });
  const secondHeaders = new Headers(fetchMock.mock.lastCall?.[1]?.headers);
  expect(secondHeaders.get(TIME_ZONE_HEADER)).toBe('Asia/Tokyo');
});

test('postPublicJson also forwards X-Time-Zone when the cookie is set', async () => {
  cookieStore.get.mockReturnValue({ value: 'Europe/Lisbon' });
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));

  await postPublicJson('/auth/sign-in', { email: 'a@b.com' }, (v): v is { ok: boolean } => Boolean(v));

  const headers = new Headers(fetchMock.mock.lastCall?.[1]?.headers);
  expect(headers.get(TIME_ZONE_HEADER)).toBe('Europe/Lisbon');
});

test.each(['America/Sao_Paulo%0AEvil', '%E6%9D%B1%E4%BA%AC'])(
  'authenticatedFetch and postPublicJson omit X-Time-Zone without throwing when lc_tz is %s',
  async (malformedCookie) => {
    cookieStore.get.mockReturnValue({ value: malformedCookie });
    fetchMock.mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })));

    await authenticatedFetch('/library');
    const authHeaders = new Headers(fetchMock.mock.lastCall?.[1]?.headers);
    expect(authHeaders.has(TIME_ZONE_HEADER)).toBe(false);

    await postPublicJson('/auth/sign-in', { email: 'a@b.com' }, (v): v is { ok: boolean } => Boolean(v));
    const publicHeaders = new Headers(fetchMock.mock.lastCall?.[1]?.headers);
    expect(publicHeaders.has(TIME_ZONE_HEADER)).toBe(false);
  },
);

test('authenticatedFetch, optionalAuthenticatedJson, and postPublicJson forward Accept-Language and respect an explicit caller header', async () => {
  getLocale.mockResolvedValue('es');
  fetchMock.mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })));

  await authenticatedFetch('/library');
  expect(new Headers(fetchMock.mock.lastCall?.[1]?.headers).get('Accept-Language')).toBe('es');

  await authenticatedFetch('/library', { headers: { 'Accept-Language': 'pt-BR' } });
  expect(new Headers(fetchMock.mock.lastCall?.[1]?.headers).get('Accept-Language')).toBe('pt-BR');

  await optionalAuthenticatedJson('/clubs', undefined, (v): v is { ok: boolean } => Boolean(v));
  expect(new Headers(fetchMock.mock.lastCall?.[1]?.headers).get('Accept-Language')).toBe('es');

  await optionalAuthenticatedJson('/clubs', { headers: { 'accept-language': 'en' } }, (v): v is { ok: boolean } =>
    Boolean(v),
  );
  expect(new Headers(fetchMock.mock.lastCall?.[1]?.headers).get('Accept-Language')).toBe('en');

  await postPublicJson('/auth/sign-in', { email: 'a@b.com' }, (v): v is { ok: boolean } => Boolean(v));
  expect(new Headers(fetchMock.mock.lastCall?.[1]?.headers).get('Accept-Language')).toBe('es');
});

test('authenticatedFetch fails open on Accept-Language when getLocale throws outside a request context', async () => {
  getLocale.mockRejectedValue(new Error('No request context'));
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));

  await authenticatedFetch('/library');

  expect(new Headers(fetchMock.mock.lastCall?.[1]?.headers).has('Accept-Language')).toBe(false);
});
