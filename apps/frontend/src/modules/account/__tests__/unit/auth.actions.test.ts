import { beforeEach, expect, test, vi } from 'vitest';
import { deleteSessionCookie } from '@/shared/session/session';
import { signUpRequest } from '../../data/auth-api.client';
import * as authActions from '../../data/auth.actions';

vi.mock('../../data/auth-api.client', () => ({
  signInRequest: vi.fn(),
  signUpRequest: vi.fn(),
}));

vi.mock('@/shared/session/session', () => ({
  setSessionCookie: vi.fn(),
  deleteSessionCookie: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  redirect: vi.fn((href: string): never => {
    throw new Error(`NEXT_REDIRECT ${href}`);
  }),
}));

const mockSignUp = vi.mocked(signUpRequest);

beforeEach(() => {
  mockSignUp.mockReset();
});

test('the Server Actions file exposes no sign-in action that could hand a token to the browser', () => {
  expect(Object.keys(authActions).sort()).toEqual(['signOutAction', 'signUpAction']);
});

test('sign-up answers only ok or the error codes', async () => {
  mockSignUp.mockResolvedValue({
    ok: true,
    data: { id: 'u-1', name: 'Ana Souza', email: 'ana@exemplo.com', locale: 'pt-BR' },
  });
  expect(await authActions.signUpAction({ name: 'Ana Souza', email: 'ana@exemplo.com', password: 'secret' })).toEqual({
    ok: true,
  });

  mockSignUp.mockResolvedValue({ ok: false, status: 409, errors: ['EMAIL_ALREADY_IN_USE'], details: [] });
  expect(await authActions.signUpAction({ name: 'Ana Souza', email: 'ana@exemplo.com', password: 'secret' })).toEqual({
    ok: false,
    errors: ['EMAIL_ALREADY_IN_USE'],
  });
});

test('sign-out deletes the session cookies and goes to /sign-in', async () => {
  await expect(authActions.signOutAction()).rejects.toThrow('NEXT_REDIRECT /sign-in');
  expect(vi.mocked(deleteSessionCookie)).toHaveBeenCalled();
});
