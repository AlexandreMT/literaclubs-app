import { beforeEach, expect, test, vi } from 'vitest';
import { DEFAULT_LOCALE, DISPLAY_TIME_ZONE, LOCALE_COOKIE } from '../../locales';

const cookieStore = vi.hoisted(() => ({ get: vi.fn() }));
const headerStore = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('next/headers', () => ({
  cookies: async () => cookieStore,
  headers: async () => headerStore,
}));

vi.mock('next-intl/server', () => ({
  getRequestConfig: <T>(factory: T): T => factory,
}));

import requestConfig from '../../request';

beforeEach(() => {
  cookieStore.get.mockReset();
  headerStore.get.mockReset();
});

test('uses a valid NEXT_LOCALE cookie over Accept-Language and sets DISPLAY_TIME_ZONE', async () => {
  cookieStore.get.mockImplementation((name: string) => (name === LOCALE_COOKIE ? { value: 'es' } : undefined));
  headerStore.get.mockReturnValue('pt-BR,pt;q=0.9');

  const config = await requestConfig({ requestLocale: Promise.resolve(undefined) });

  expect(config.locale).toBe('es');
  expect(config.timeZone).toBe(DISPLAY_TIME_ZONE);
});

test('falls back to Accept-Language when NEXT_LOCALE cookie is absent or invalid', async () => {
  cookieStore.get.mockReturnValue({ value: 'fr-FR' });
  headerStore.get.mockReturnValue('fr-FR,fr;q=0.9,pt-PT;q=0.8,en;q=0.7');

  const config = await requestConfig({ requestLocale: Promise.resolve(undefined) });

  expect(config.locale).toBe('pt-BR');
});

test('falls back to DEFAULT_LOCALE (en) when cookie and Accept-Language do not match', async () => {
  cookieStore.get.mockReturnValue(undefined);
  headerStore.get.mockReturnValue('ja,de;q=0.8');

  const config = await requestConfig({ requestLocale: Promise.resolve(undefined) });

  expect(config.locale).toBe(DEFAULT_LOCALE);
  expect(DEFAULT_LOCALE).toBe('en');
});
