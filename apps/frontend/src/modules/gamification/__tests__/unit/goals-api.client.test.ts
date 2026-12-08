import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { GamificationErrors } from '@literaclubs/gamification';
import { pickClientMessages } from '@/i18n/messages';
import ptBR from '../../../../../messages/pt-BR.json';
import { deleteGoal, fetchGoalProgress, putGoal, putGoalSettings } from '../../data/goals-api.client';
import { removeGoalAction, setGoalAction, setGoalsEnabledAction } from '../../data/goals.actions';

vi.mock('@/shared/session/session', () => ({ getSessionToken: async (): Promise<string> => 'session-token' }));

const API_URL = 'http://api.test/api/v1';
const fetchMock = vi.fn<typeof fetch>();

function respond(status: number, body: unknown): void {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

function respondEmpty(status: number): void {
  fetchMock.mockResolvedValue(new Response(null, { status }));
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

describe('goals-api.client', () => {
  test('fetchGoalProgress calls GET /goals/reading/:year and validates DTO shape', async () => {
    const dto = { year: 2026, enabled: true, target: 24, finished: 14, reached: false };
    respond(200, dto);

    expect(await fetchGoalProgress(2026)).toEqual({ ok: true, data: dto });
    const { url, init } = lastRequest();
    expect(url).toBe(`${API_URL}/goals/reading/2026`);
    expect(init.method).toBeUndefined();
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer session-token');

    respond(200, { year: '2026', enabled: true, finished: 14, reached: false });
    expect(await fetchGoalProgress(2026)).toEqual({
      ok: false,
      status: 200,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });
  });

  test('putGoal and setGoalAction call PUT /goals/reading/:year and map errors', async () => {
    const dto = { year: 2026, enabled: true, target: 24, finished: 14, reached: false };
    respond(200, dto);

    expect(await putGoal(2026, { targetBooks: 24 })).toEqual({ ok: true, data: dto });
    expect(lastRequest().url).toBe(`${API_URL}/goals/reading/2026`);
    expect(lastRequest().init.method).toBe('PUT');
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ targetBooks: 24 });

    respond(400, { message: ['GOAL_TARGET_INVALID'] });
    expect(await setGoalAction(2026, 0)).toEqual({ ok: false, errors: ['GOAL_TARGET_INVALID'] });
  });

  test('deleteGoal and removeGoalAction call DELETE /goals/reading/:year expecting 204', async () => {
    respondEmpty(204);

    expect(await deleteGoal(2026)).toEqual({ ok: true, data: null });
    expect(lastRequest().url).toBe(`${API_URL}/goals/reading/2026`);
    expect(lastRequest().init.method).toBe('DELETE');

    respond(400, { message: ['GOAL_YEAR_INVALID'] });
    expect(await removeGoalAction(1999)).toEqual({ ok: false, errors: ['GOAL_YEAR_INVALID'] });
  });

  test('putGoalSettings and setGoalsEnabledAction call PUT /goals/settings expecting 204', async () => {
    respondEmpty(204);

    expect(await putGoalSettings({ goalsEnabled: false })).toEqual({ ok: true, data: null });
    expect(lastRequest().url).toBe(`${API_URL}/goals/settings`);
    expect(lastRequest().init.method).toBe('PUT');
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ goalsEnabled: false });

    respondEmpty(204);
    expect(await setGoalsEnabledAction(true)).toEqual({ ok: true, data: null });
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ goalsEnabled: true });
  });
});

describe('gamification error translations and client message group', () => {
  test.each(Object.values(GamificationErrors))('errors.%s is translated in pt-BR', (code) => {
    const message = (ptBR.errors as Record<string, unknown>)[code];
    expect(typeof message).toBe('string');
    expect((message as string).length).toBeGreaterThan(0);
  });

  test('goals messages are picked for client components', () => {
    expect('goals' in pickClientMessages(ptBR)).toBe(true);
  });
});
