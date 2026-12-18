import {
  AppLocale as AppLocaleVO,
  type AppLocaleCode,
  DEFAULT_APP_LOCALE,
  resolveAppLocale,
} from '@literaclubs/shared';

export function resolveLocale(
  candidate: string | undefined,
  locales: readonly string[] = [],
  defaultLocale: string = DEFAULT_APP_LOCALE,
): string {
  if (candidate !== undefined && locales.length > 0 && locales.includes(candidate)) {
    return candidate;
  }
  const parsed = AppLocaleVO.tryCreate(candidate);
  if (parsed.isOk && (locales.length === 0 || locales.includes(parsed.instance.value))) {
    return parsed.instance.value;
  }
  if (locales.length === 0) {
    return resolveAppLocale(candidate, defaultLocale as AppLocaleCode);
  }
  return defaultLocale;
}
