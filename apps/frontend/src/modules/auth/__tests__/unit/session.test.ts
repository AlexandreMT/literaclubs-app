import { beforeEach, expect, test, vi } from 'vitest';

const store = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => store }));
vi.mock('next/server', () => ({ connection: async () => undefined }));

import { deleteSessionCookie, getRememberMe, setSessionCookie } from '../../data/session';
import { SESSION_MAX_AGE_SECONDS } from '../../data/session-token';

beforeEach(() => {
  store.get.mockReset();
  store.set.mockReset();
  store.delete.mockReset();
});

test('remember me writes both HttpOnly cookies with the same maxAge', async () => {
  await setSessionCookie('jwt', true);
  const options = expect.objectContaining({ httpOnly: true, maxAge: SESSION_MAX_AGE_SECONDS });
  expect(store.set).toHaveBeenCalledWith('lc_session', 'jwt', options);
  expect(store.set).toHaveBeenCalledWith('lc_remember', '1', options);
});

test('without remember me both are session cookies and lc_remember is deleted', async () => {
  await setSessionCookie('jwt', false);
  const [, , sessionOptions] = store.set.mock.calls[0];
  expect(sessionOptions).not.toHaveProperty('maxAge');
  expect(store.set).toHaveBeenCalledTimes(1);
  expect(store.delete).toHaveBeenCalledWith('lc_remember');
});

test('deleteSessionCookie deletes both and getRememberMe reads lc_remember', async () => {
  await deleteSessionCookie();
  expect(store.delete).toHaveBeenCalledWith('lc_session');
  expect(store.delete).toHaveBeenCalledWith('lc_remember');

  store.get.mockReturnValue({ value: '1' });
  expect(await getRememberMe()).toBe(true);
  store.get.mockReturnValue(undefined);
  expect(await getRememberMe()).toBe(false);
});
