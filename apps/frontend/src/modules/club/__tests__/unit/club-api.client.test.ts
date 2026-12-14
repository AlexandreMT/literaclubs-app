import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const session = vi.hoisted(() => ({ token: 'session-token' as string | null }));
vi.mock('@/shared/session/session', () => ({ getSessionToken: async (): Promise<string | null> => session.token }));
const redirectMock = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  redirect: redirectMock,
  unstable_rethrow: (error: unknown) => {
    throw error;
  },
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

import {
  checkSlug,
  discardDraft,
  fetchClubBySlug,
  fetchCurrentDraft,
  forwardCover,
  publishDraft,
  removeCover,
  saveDraftStep,
  searchGenres,
  startDraft,
} from '../../data/club-api.client';
import { discardDraftAction, publishDraftAction, saveDraftStepAction, startDraftAction } from '../../data/club.actions';

const fetchMock = vi.fn<typeof fetch>();
const respond = (status: number, body?: unknown) =>
  fetchMock.mockResolvedValue(new Response(body === undefined ? null : JSON.stringify(body), { status }));
const last = () => {
  const [url, init] = fetchMock.mock.lastCall ?? [];
  return { url: String(url), init: init ?? {}, headers: new Headers(init?.headers) };
};

const view = { id: 'c1', name: 'Clube', furthestStep: 'identity', status: 'draft', genres: [], coverUrl: null };

beforeEach(() => {
  session.token = 'session-token';
  fetchMock.mockReset();
  redirectMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('API_URL', 'http://api.test/api/v1');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('club api client', () => {
  test('saveDraftStep sends PATCH /clubs/drafts/<id>/steps/audience with the JSON body', async () => {
    respond(200, { draft: view, slugConflict: null });
    const result = await saveDraftStep('c1', 'audience' as never, { advance: true, clubType: 'general' } as never);
    expect(result.ok).toBe(true);
    const { url, init, headers } = last();
    expect(url).toBe('http://api.test/api/v1/clubs/drafts/c1/steps/audience');
    expect(init.method).toBe('PATCH');
    expect(init.body).toBe(JSON.stringify({ advance: true, clubType: 'general' }));
    expect(headers.get('Authorization')).toBe('Bearer session-token');
  });

  test('startDraft posts the name', async () => {
    respond(201, { draft: view, slugConflict: null });
    await startDraft('Clube');
    expect(last().url).toBe('http://api.test/api/v1/clubs/drafts');
    expect(last().init.method).toBe('POST');
    expect(last().init.body).toBe(JSON.stringify({ name: 'Clube' }));
  });

  test('fetchCurrentDraft answers null on 204 and the draft on 200', async () => {
    respond(204);
    expect(await fetchCurrentDraft()).toEqual({ ok: true, data: null });
    respond(200, view);
    expect(await fetchCurrentDraft()).toEqual({ ok: true, data: view });
    expect(last().url).toBe('http://api.test/api/v1/clubs/drafts/current');
  });

  test('publishDraft, discardDraft, checkSlug, searchGenres hit their routes', async () => {
    respond(200, { slug: 'clube' });
    expect(await publishDraft('c1')).toEqual({ ok: true, data: { slug: 'clube' } });
    expect(last().url).toBe('http://api.test/api/v1/clubs/drafts/c1/publish');

    respond(204);
    expect(await discardDraft('c1')).toEqual({ ok: true, data: null });
    expect(last().init.method).toBe('DELETE');

    respond(200, { slug: 'a-b', available: true, suggestion: null });
    await checkSlug('a-b');
    expect(last().url).toBe('http://api.test/api/v1/clubs/slug-availability?slug=a-b');

    respond(200, [{ id: 'g1', key: 'romance', name: 'Romance' }]);
    const genres = await searchGenres('rom');
    expect(genres.ok).toBe(true);
    expect(last().url).toBe('http://api.test/api/v1/catalog/genres?query=rom&limit=8');
  });

  test('a backend failure carries its codes and details', async () => {
    respond(400, { message: ['CLUB_INCOMPLETE'], details: [{ fields: ['description'] }] });
    expect(await publishDraft('c1')).toEqual({
      ok: false,
      status: 400,
      errors: ['CLUB_INCOMPLETE'],
      details: [{ fields: ['description'] }],
    });
  });

  test('fetchClubBySlug without a session sends no Authorization and does not redirect', async () => {
    session.token = null;
    respond(200, view);
    const result = await fetchClubBySlug('sertoes');
    expect(result.ok).toBe(true);
    expect(last().url).toBe('http://api.test/api/v1/clubs/sertoes');
    expect(last().headers.get('Authorization')).toBeNull();
    expect(redirectMock).not.toHaveBeenCalled();
  });

  test('fetchClubBySlug with a session sends Authorization', async () => {
    respond(200, view);
    await fetchClubBySlug('sertoes');
    expect(last().headers.get('Authorization')).toBe('Bearer session-token');
  });

  test('fetchClubBySlug answers the failure of an unknown club', async () => {
    respond(404, { message: ['CLUB_NOT_FOUND'] });
    expect(await fetchClubBySlug('nada')).toMatchObject({ ok: false, status: 404, errors: ['CLUB_NOT_FOUND'] });
  });

  test('forwardCover posts multipart to /clubs/<id>/cover and removeCover deletes it', async () => {
    respond(200, { coverMediaId: 'm1', coverUrl: 'http://img/m1.webp' });
    const file = new File(['x'], 'capa.png', { type: 'image/png' });
    const result = await forwardCover('c1', file);
    expect(result).toEqual({ ok: true, data: { coverMediaId: 'm1', coverUrl: 'http://img/m1.webp' } });
    const { url, init, headers } = last();
    expect(url).toBe('http://api.test/api/v1/clubs/c1/cover');
    expect(init.method).toBe('POST');
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.body as FormData).get('file')).toBeInstanceOf(File);
    expect(headers.get('Content-Type')).toBeNull();

    respond(204);
    expect(await removeCover('c1')).toEqual({ ok: true, data: null });
    expect(last().url).toBe('http://api.test/api/v1/clubs/c1/cover');
    expect(last().init.method).toBe('DELETE');
  });
});

describe('club actions', () => {
  test('return data or errors with details, never a token', async () => {
    respond(201, { draft: view, slugConflict: null });
    expect(await startDraftAction('Clube')).toEqual({ ok: true, data: { draft: view, slugConflict: null } });

    respond(409, { message: ['CLUB_DRAFT_EXISTS'] });
    expect(await startDraftAction('Clube')).toEqual({ ok: false, errors: ['CLUB_DRAFT_EXISTS'], details: [] });

    respond(400, { message: ['CLUB_INCOMPLETE'], details: [{ fields: ['rules'] }] });
    expect(await publishDraftAction('c1')).toEqual({
      ok: false,
      errors: ['CLUB_INCOMPLETE'],
      details: [{ fields: ['rules'] }],
    });

    respond(200, { draft: view, slugConflict: null });
    expect((await saveDraftStepAction('c1', 'identity' as never, { name: 'X' } as never)).ok).toBe(true);

    respond(204);
    expect(await discardDraftAction('c1')).toEqual({ ok: true, data: null });
  });
});
