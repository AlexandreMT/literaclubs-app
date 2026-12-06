import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { confirmEmailChangeRequest } from '../../auth-api.client';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  unstable_rethrow: vi.fn(),
}));
vi.mock('@/shared/session/session', () => ({ getSessionToken: vi.fn() }));

function answer(status: number, body: unknown): void {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://api.test/api/v1');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test('a 503 keeps the string codes of its body', async () => {
  answer(503, { statusCode: 503, message: ['MAIL_DELIVERY_FAILED'] });
  const result = await confirmEmailChangeRequest('t');
  expect(result).toMatchObject({ ok: false, status: 503, errors: ['MAIL_DELIVERY_FAILED'] });
});

test('a plain 500 maps to the generic API error', async () => {
  answer(500, { statusCode: 500, message: ['An unexpected error occurred. Please try again later.'] });
  const result = await confirmEmailChangeRequest('t');
  expect(result).toMatchObject({ ok: false, status: 500, errors: ['DEFAULT_API_ERROR'] });
});
