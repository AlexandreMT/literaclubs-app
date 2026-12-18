import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ClubErrors } from '@literaclubs/club';
import { getMessage } from '@/shared/i18n';
import ptBR from '../../../../../messages/pt-BR.json';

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
  changeBook,
  concludeReading,
  fetchClubReading,
  fetchCurrentReadings,
  forwardMaterial,
  materialDownloadUrl,
  removeMaterial,
  removeReading,
  removeStage,
  saveStage,
  startReading,
} from '../../data/club-reading-api.client';
import {
  materialDownloadAction,
  removeReadingAction,
  saveStageAction,
  startReadingAction,
} from '../../data/club-reading.actions';
import { clubReadingErrorParams } from '../../data/club-reading-error.util';

const fetchMock = vi.fn<typeof fetch>();
const respond = (status: number, body?: unknown) =>
  fetchMock.mockResolvedValue(new Response(body === undefined ? null : JSON.stringify(body), { status }));
const last = () => {
  const [url, init] = fetchMock.mock.lastCall ?? [];
  return { url: String(url), init: init ?? {}, headers: new Headers(init?.headers) };
};

const VERSION = '2026-12-16T14:03:21.512Z';
const fields = {
  pageFrom: 1,
  pageTo: 148,
  discussionDate: '2026-12-20',
  discussionTime: '19:00',
};
const API = 'http://api.test/api/v1/clubs/leitores/readings';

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

describe('reads', () => {
  test('fetchClubReading without a session sends no Authorization and never redirects', async () => {
    session.token = null;
    respond(200, { id: 'r1', slug: 'memorias', book: { workId: 'w1' }, stages: [] });
    const result = await fetchClubReading('leitores', 'memorias');
    expect(result.ok).toBe(true);
    expect(last().url).toBe(`${API}/memorias`);
    expect(last().headers.has('Authorization')).toBe(false);
    expect(redirectMock).not.toHaveBeenCalled();
  });

  test('fetchClubReading with a session sends the token', async () => {
    respond(200, { id: 'r1', slug: 'memorias', book: { workId: 'w1' }, stages: [] });
    await fetchClubReading('leitores', 'memorias');
    expect(last().headers.get('Authorization')).toBe('Bearer session-token');
  });

  test('fetchCurrentReadings reads GET /readings/current', async () => {
    respond(200, { canManage: false, readings: [] });
    expect(await fetchCurrentReadings('leitores')).toEqual({ ok: true, data: { canManage: false, readings: [] } });
    expect(last().url).toBe(`${API}/current`);
  });

  test('a body of the wrong shape fails with the generic error', async () => {
    respond(200, { nope: true });
    const result = await fetchCurrentReadings('leitores');
    expect(result.ok).toBe(false);
  });
});

describe('writes', () => {
  test('startReading POSTs the body and answers the slug', async () => {
    respond(201, { slug: 'memorias' });
    const body = { workId: 'w1', startsOn: '2026-12-01', firstStage: fields };
    expect(await startReading('leitores', body)).toEqual({ ok: true, data: { slug: 'memorias' } });
    expect(last().url).toBe(API);
    expect(last().init.method).toBe('POST');
    expect(JSON.parse(String(last().init.body))).toEqual(body);
  });

  test('saveStage POSTs a new stage and PATCHes an existing one, each with the reading version', async () => {
    respond(201, { stageId: 's1' });
    await saveStage('leitores', 'memorias', { stage: fields, expectedUpdatedAt: VERSION });
    expect(last().url).toBe(`${API}/memorias/stages`);
    expect(last().init.method).toBe('POST');
    expect(JSON.parse(String(last().init.body))).toEqual({ stage: fields, expectedUpdatedAt: VERSION });

    respond(200, { stageId: 's1' });
    expect(
      await saveStage(
        'leitores',
        'memorias',
        { stage: fields, startsOn: '2026-12-02', expectedUpdatedAt: VERSION },
        's1',
      ),
    ).toEqual({
      ok: true,
      data: { stageId: 's1' },
    });
    expect(last().url).toBe(`${API}/memorias/stages/s1`);
    expect(last().init.method).toBe('PATCH');
    expect(JSON.parse(String(last().init.body))).toMatchObject({ expectedUpdatedAt: VERSION });
  });

  test('removeStage, removeMaterial, concludeReading, removeReading answer null on 204', async () => {
    respond(204);
    expect(await removeStage('leitores', 'memorias', 's1', VERSION)).toEqual({ ok: true, data: null });
    expect([last().url, last().init.method]).toEqual([
      `${API}/memorias/stages/s1?expectedUpdatedAt=${encodeURIComponent(VERSION)}`,
      'DELETE',
    ]);
    expect(await removeMaterial('leitores', 'memorias', 'm1')).toEqual({ ok: true, data: null });
    expect([last().url, last().init.method]).toEqual([`${API}/memorias/materials/m1`, 'DELETE']);
    expect(await concludeReading('leitores', 'memorias')).toEqual({ ok: true, data: null });
    expect([last().url, last().init.method]).toEqual([`${API}/memorias/conclude`, 'POST']);
    expect(await removeReading('leitores', 'memorias')).toEqual({ ok: true, data: null });
    expect([last().url, last().init.method]).toEqual([`${API}/memorias`, 'DELETE']);
  });

  test('changeBook PUTs the book with the reading version', async () => {
    respond(204);
    expect(await changeBook('leitores', 'memorias', { workId: 'w2', expectedUpdatedAt: VERSION })).toEqual({
      ok: true,
      data: null,
    });
    expect([last().url, last().init.method]).toEqual([`${API}/memorias/book`, 'PUT']);
    expect(JSON.parse(String(last().init.body))).toEqual({ workId: 'w2', expectedUpdatedAt: VERSION });
  });

  test('forwardMaterial sends the multipart body as is', async () => {
    respond(201, { materialId: 'm1' });
    const form = new FormData();
    form.set('title', 'Guia');
    form.set('file', new File(['x'], 'guia.pdf', { type: 'application/pdf' }));
    expect(await forwardMaterial('leitores', 'memorias', form)).toEqual({ ok: true, data: { materialId: 'm1' } });
    expect(last().url).toBe(`${API}/memorias/materials`);
    expect(last().init.body).toBe(form);
    expect(last().headers.has('Content-Type')).toBe(false);
  });

  test('materialDownloadUrl reads the signed url', async () => {
    respond(200, { url: 'https://files/guia.pdf' });
    expect(await materialDownloadUrl('leitores', 'memorias', 'm1')).toEqual({
      ok: true,
      data: { url: 'https://files/guia.pdf' },
    });
    expect(last().url).toBe(`${API}/memorias/materials/m1/download`);
  });
});

describe('actions', () => {
  test('answer the data or the codes and details, never a token', async () => {
    respond(201, { slug: 'memorias' });
    expect(await startReadingAction('leitores', { workId: 'w1', startsOn: '2026-12-01', firstStage: fields })).toEqual({
      ok: true,
      data: { slug: 'memorias' },
    });

    respond(400, {
      message: [ClubErrors.CLUB_READING_STAGE_OVERLAP],
      details: [{ stage: 2, previousStage: 1, previousPageTo: 148 }],
    });
    const failed = await saveStageAction('leitores', 'memorias', { stage: fields, expectedUpdatedAt: VERSION });
    expect(failed).toEqual({
      ok: false,
      errors: ['CLUB_READING_STAGE_OVERLAP'],
      details: [{ stage: 2, previousStage: 1, previousPageTo: 148 }],
    });
    expect(JSON.stringify(failed)).not.toContain('session-token');

    respond(204);
    expect(await removeReadingAction('leitores', 'memorias')).toEqual({ ok: true, data: null });

    respond(403, {
      message: [ClubErrors.CLUB_READING_MATERIAL_NOT_YET_AVAILABLE],
      details: [{ availableOn: '2026-12-20' }],
    });
    expect(await materialDownloadAction('leitores', 'memorias', 'm1')).toEqual({
      ok: false,
      errors: ['CLUB_READING_MATERIAL_NOT_YET_AVAILABLE'],
      details: [{ availableOn: '2026-12-20' }],
    });
  });
});

describe('error translations in pt-BR', () => {
  test.each([
    ...Object.values(ClubErrors).filter((code) => code.startsWith('CLUB_READING_')),
    'DOCUMENT_TOO_LARGE',
    'DOCUMENT_INVALID_TYPE',
  ])('errors.%s is translated', (code) => {
    const message = (ptBR.errors as Record<string, unknown>)[code];
    expect(typeof message).toBe('string');
    expect((message as string).length).toBeGreaterThan(0);
  });
});

describe('error messages with parameters', () => {
  test('the discussion order picks its wording from mustBe', () => {
    const params = { stage: 2, neighborDate: '20/12/2026' };
    expect(
      getMessage('CLUB_READING_DISCUSSION_OUT_OF_ORDER', { locale: 'pt-BR', params: { ...params, mustBe: 'after' } }),
    ).toBe('A discussão da etapa 2 precisa ser depois de 20/12/2026.');
    expect(
      getMessage('CLUB_READING_DISCUSSION_OUT_OF_ORDER', { locale: 'pt-BR', params: { ...params, mustBe: 'before' } }),
    ).toBe('A discussão da etapa 2 precisa ser antes de 20/12/2026.');
  });

  test('stage 1 against the reading start may fall on that day (mustBe onOrAfter)', () => {
    const params = { stage: 1, neighborDate: '20/12/2026', mustBe: 'onOrAfter' };
    expect(getMessage('CLUB_READING_DISCUSSION_OUT_OF_ORDER', { locale: 'pt-BR', params })).toBe(
      'A discussão da etapa 1 precisa ser no dia 20/12/2026 ou depois.',
    );
    expect(
      clubReadingErrorParams(
        { stage: 1, neighborStage: null, neighborDate: '2026-12-20', mustBe: 'onOrAfter' },
        {
          date: (day) => `date(${day})`,
          size: String,
        },
      ),
    ).toEqual({ stage: 1, neighborDate: 'date(2026-12-20)', mustBe: 'onOrAfter' });
  });

  test('the overlap names the page to start at', () => {
    expect(
      getMessage('CLUB_READING_STAGE_OVERLAP', {
        locale: 'pt-BR',
        params: { stage: 2, previousStage: 1, previousPageTo: 148, next: 149 },
      }),
    ).toBe('A etapa 1 vai até a página 148. Comece a etapa 2 na 149.');
  });
});
