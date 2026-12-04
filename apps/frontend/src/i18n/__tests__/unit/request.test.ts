import { expect, test, vi } from 'vitest';
import { DEFAULT_LOCALE, DISPLAY_TIME_ZONE } from '../../locales';

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
}));

// `getRequestConfig` only tags the factory for the plugin; the test calls the factory itself.
vi.mock('next-intl/server', () => ({
  getRequestConfig: <T>(factory: T): T => factory,
}));

test('the request config sets the display zone, so server-rendered instants never use the server zone', async () => {
  const { default: requestConfig } = await import('../../request');
  const config = await requestConfig({ requestLocale: Promise.resolve(undefined) });
  expect(config.locale).toBe(DEFAULT_LOCALE);
  expect(config.timeZone).toBe(DISPLAY_TIME_ZONE);
  expect(DISPLAY_TIME_ZONE).toBe('America/Sao_Paulo');
});
