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

import { POST } from '../../route';

const fetchMock = vi.fn<typeof fetch>();
const params = Promise.resolve({ slug: 'leitores', readingSlug: 'memorias' });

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
  return new NextRequest('http://app.test/clubs/leitores/readings/memorias/materials', { method: 'POST', body: form });
}

test('POST forwards the multipart body to the reading materials and answers the data', async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ materialId: 'm1' }), { status: 201 }));
  const response = await POST(
    postRequest({ title: 'Guia', file: new File(['x'], 'guia.pdf', { type: 'application/pdf' }) }),
    { params },
  );

  const [url, init] = fetchMock.mock.lastCall ?? [];
  expect(String(url)).toBe('http://api.test/api/v1/clubs/leitores/readings/memorias/materials');
  expect((init?.body as FormData).get('title')).toBe('Guia');
  expect((init?.body as FormData).get('file')).toBeInstanceOf(File);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, data: { materialId: 'm1' } });
});

test('POST accepts a link without a file', async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ materialId: 'm2' }), { status: 201 }));
  const response = await POST(postRequest({ title: 'Guia', url: 'https://exemplo.com' }), { params });
  expect(response.status).toBe(200);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('POST answers the backend status, codes and details', async () => {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ message: ['DOCUMENT_TOO_LARGE'], details: [{ maxBytes: 10485760 }] }), {
      status: 400,
    }),
  );
  const response = await POST(postRequest({ title: 'Guia', file: new File(['x'], 'guia.pdf') }), { params });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({
    ok: false,
    errors: ['DOCUMENT_TOO_LARGE'],
    details: [{ maxBytes: 10485760 }],
  });
});

test('POST without a file or a link answers 400 and never calls the backend', async () => {
  const response = await POST(postRequest({ title: 'Guia' }), { params });
  expect(response.status).toBe(400);
  expect(fetchMock).not.toHaveBeenCalled();
});

test('POST forwards kind=video and videoRole with url', async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ materialId: 'm3' }), { status: 201 }));
  const response = await POST(
    postRequest({
      kind: 'video',
      videoRole: 'live',
      title: 'Live',
      url: 'https://www.youtube.com/live/dQw4w9WgXcQ',
    }),
    { params },
  );
  const [, init] = fetchMock.mock.lastCall ?? [];
  expect((init?.body as FormData).get('kind')).toBe('video');
  expect((init?.body as FormData).get('videoRole')).toBe('live');
  expect(response.status).toBe(200);
});
