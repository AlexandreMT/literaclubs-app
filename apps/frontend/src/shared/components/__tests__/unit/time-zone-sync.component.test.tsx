import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { render } from '@testing-library/react';
import { TIME_ZONE_COOKIE } from '@/shared/api/api.constant';
import { TimeZoneSync } from '../../time-zone-sync.component';

function clearTimeZoneCookie(): void {
  document.cookie = `${TIME_ZONE_COOKIE}=; Path=/; Max-Age=0`;
}

beforeEach(() => {
  clearTimeZoneCookie();
});

afterEach(() => {
  vi.restoreAllMocks();
  clearTimeZoneCookie();
});

test('writes the browser IANA time zone into the lc_tz cookie on mount', () => {
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
    locale: 'pt-BR',
    calendar: 'gregory',
    numberingSystem: 'latn',
    timeZone: 'America/Sao_Paulo',
  });

  render(<TimeZoneSync />);

  expect(document.cookie).toContain(`${TIME_ZONE_COOKIE}=${encodeURIComponent('America/Sao_Paulo')}`);
});

test('updates the cookie when the browser time zone changes', () => {
  document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent('America/Sao_Paulo')}; Path=/`;

  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
    locale: 'en-US',
    calendar: 'gregory',
    numberingSystem: 'latn',
    timeZone: 'Europe/Lisbon',
  });

  render(<TimeZoneSync />);

  expect(document.cookie).toContain(`${TIME_ZONE_COOKIE}=${encodeURIComponent('Europe/Lisbon')}`);
});
