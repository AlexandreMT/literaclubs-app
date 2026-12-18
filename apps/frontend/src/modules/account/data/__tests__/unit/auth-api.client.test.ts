import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { confirmEmailChangeRequest, signInRequest, signUpRequest } from '../../auth-api.client';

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

test('signInRequest accepts a valid user.locale and rejects missing or invalid locale', async () => {
  answer(200, {
    accessToken: 'jwt',
    user: { id: 'u1', name: 'Ana', email: 'ana@exemplo.com', locale: 'pt-BR' },
  });
  expect(await signInRequest({ email: 'ana@exemplo.com', password: 'secret' })).toEqual({
    ok: true,
    data: {
      accessToken: 'jwt',
      user: { id: 'u1', name: 'Ana', email: 'ana@exemplo.com', locale: 'pt-BR' },
    },
  });

  answer(200, {
    accessToken: 'jwt',
    user: { id: 'u1', name: 'Ana', email: 'ana@exemplo.com' },
  });
  expect(await signInRequest({ email: 'ana@exemplo.com', password: 'secret' })).toMatchObject({
    ok: false,
    errors: ['DEFAULT_API_ERROR'],
  });

  answer(200, {
    accessToken: 'jwt',
    user: { id: 'u1', name: 'Ana', email: 'ana@exemplo.com', locale: 'fr-FR' },
  });
  expect(await signInRequest({ email: 'ana@exemplo.com', password: 'secret' })).toMatchObject({
    ok: false,
    errors: ['DEFAULT_API_ERROR'],
  });
});

test('signUpRequest validates AccountDTO.locale', async () => {
  answer(201, { id: 'u1', name: 'Ana', email: 'ana@exemplo.com', locale: 'es' });
  expect(await signUpRequest({ name: 'Ana', email: 'ana@exemplo.com', password: 'secret' })).toEqual({
    ok: true,
    data: { id: 'u1', name: 'Ana', email: 'ana@exemplo.com', locale: 'es' },
  });

  answer(201, { id: 'u1', name: 'Ana', email: 'ana@exemplo.com' });
  expect(await signUpRequest({ name: 'Ana', email: 'ana@exemplo.com', password: 'secret' })).toMatchObject({
    ok: false,
    errors: ['DEFAULT_API_ERROR'],
  });
});
