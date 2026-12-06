import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { RoleDetailDTO } from '@literaclubs/access';
import { AccessUnavailableError, fetchMyAccess, lookUpAccount, reviseRole } from '../../data/access-api.client';

vi.mock('@/modules/account/data/session', () => ({ getSessionToken: async (): Promise<string> => 'session-token' }));

const API_URL = 'http://api.test/api/v1';
const fetchMock = vi.fn<typeof fetch>();

const moderator: RoleDetailDTO = {
  ref: 'moderator',
  id: '00000000-0000-4000-8000-000000000001',
  key: 'moderator',
  name: 'Moderação',
  description: 'Cuida das denúncias e do que aparece nos clubes.',
  isSystem: true,
  permissions: ['reports.review'],
  lockedPermissions: [],
  unavailablePermissions: ['roles.manage'],
  assignable: true,
  version: 3,
  peopleCount: 5,
  updatedAt: '2026-11-28T14:32:00.000Z',
  updatedBy: null,
};

function respond(status: number, body: unknown): void {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

function lastRequest(): { url: string; init: RequestInit } {
  const [url, init] = fetchMock.mock.lastCall ?? [];
  return { url: String(url), init: init ?? {} };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('API_URL', API_URL);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test('fetchMyAccess drops keys this build does not know', async () => {
  respond(200, { platform: ['metrics.view', 'future.key'] });
  expect(await fetchMyAccess()).toEqual(['metrics.view']);
  const { url, init } = lastRequest();
  expect(url).toBe(`${API_URL}/me/access`);
  expect(new Headers(init.headers).get('Authorization')).toBe('Bearer session-token');
});

test('fetchMyAccess throws AccessUnavailableError when the API fails', async () => {
  respond(500, { message: 'Internal server error' });
  await expect(fetchMyAccess()).rejects.toBeInstanceOf(AccessUnavailableError);
});

test('fetchMyAccess throws AccessUnavailableError when the API cannot be reached', async () => {
  fetchMock.mockRejectedValue(new TypeError('fetch failed'));
  await expect(fetchMyAccess()).rejects.toBeInstanceOf(AccessUnavailableError);
});

test('fetchMyAccess throws AccessUnavailableError on a body it cannot read', async () => {
  respond(200, { platform: 'metrics.view' });
  await expect(fetchMyAccess()).rejects.toBeInstanceOf(AccessUnavailableError);
});

test('reviseRole sends the draft as JSON and answers a version conflict with its details', async () => {
  respond(409, { message: ['ROLE_VERSION_CONFLICT'], details: [moderator] });
  const draft = {
    expectedVersion: 2,
    name: 'Moderação',
    description: 'Cuida das denúncias.',
    permissions: ['reports.review' as const],
    confirmed: true,
    reason: 'Ajuste',
  };

  expect(await reviseRole('team role/1', draft)).toEqual({
    ok: false,
    status: 409,
    errors: ['ROLE_VERSION_CONFLICT'],
    details: [moderator],
  });
  const { url, init } = lastRequest();
  expect(url).toBe(`${API_URL}/access/roles/team%20role%2F1`);
  expect(init.method).toBe('PUT');
  expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
  expect(JSON.parse(String(init.body))).toEqual(draft);
});

test('lookUpAccount puts the e-mail in the query and answers the account', async () => {
  const lookup = {
    account: { id: moderator.id, name: 'Ana Souza', email: 'ana+1@exemplo.com', createdAt: '2026-01-09T00:00:00.000Z' },
    roles: [],
  };
  respond(200, lookup);
  expect(await lookUpAccount('ana+1@exemplo.com')).toEqual({ ok: true, data: lookup });
  expect(lastRequest().url).toBe(`${API_URL}/access/accounts/lookup?email=ana%2B1%40exemplo.com`);
});

test('a success body of the wrong shape becomes the generic API error', async () => {
  respond(200, { account: null });
  expect(await lookUpAccount('ana@exemplo.com')).toEqual({
    ok: false,
    status: 200,
    errors: ['DEFAULT_API_ERROR'],
    details: [],
  });
});
