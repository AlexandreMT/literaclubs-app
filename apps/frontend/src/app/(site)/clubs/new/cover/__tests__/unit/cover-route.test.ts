// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/shared/session/session', () => ({ getSessionToken: async (): Promise<string> => 'session-token' }));
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  unstable_rethrow: (error: unknown) => {
    throw error;
  },
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

import { DELETE, POST } from '../../route';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('API_URL', 'http://api.test/api/v1');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function postRequest(fields: Record<string, string | File>): NextRequest {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return new NextRequest('http://app.test/clubs/new/cover', { method: 'POST', body: form });
}

test('POST forwards the file to /clubs/<id>/cover and answers the data', async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ coverMediaId: 'm1', coverUrl: 'http://img/m1.webp' })));
  const response = await POST(postRequest({ clubId: 'c1', file: new File(['x'], 'capa.png', { type: 'image/png' }) }));

  const [url, init] = fetchMock.mock.lastCall ?? [];
  expect(String(url)).toBe('http://api.test/api/v1/clubs/c1/cover');
  expect((init?.body as FormData).get('file')).toBeInstanceOf(File);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, data: { coverMediaId: 'm1', coverUrl: 'http://img/m1.webp' } });
});

test('POST answers the backend status, codes and details', async () => {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ message: ['IMAGE_TOO_LARGE'], details: [{ maxBytes: 5242880 }] }), { status: 400 }),
  );
  const response = await POST(postRequest({ clubId: 'c1', file: new File(['x'], 'capa.png') }));
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({
    ok: false,
    errors: ['IMAGE_TOO_LARGE'],
    details: [{ maxBytes: 5242880 }],
  });
});

test('POST without a clubId or a file answers 400 and never calls the backend', async () => {
  const noClub = await POST(postRequest({ file: new File(['x'], 'capa.png') }));
  expect(noClub.status).toBe(400);
  const noFile = await POST(postRequest({ clubId: 'c1' }));
  expect(noFile.status).toBe(400);
  expect(fetchMock).not.toHaveBeenCalled();
});

test('DELETE removes the cover of ?clubId and answers 400 without it', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
  const response = await DELETE(new NextRequest('http://app.test/clubs/new/cover?clubId=c1', { method: 'DELETE' }));
  expect(String(fetchMock.mock.lastCall?.[0])).toBe('http://api.test/api/v1/clubs/c1/cover');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, data: null });

  const missing = await DELETE(new NextRequest('http://app.test/clubs/new/cover', { method: 'DELETE' }));
  expect(missing.status).toBe(400);
});
