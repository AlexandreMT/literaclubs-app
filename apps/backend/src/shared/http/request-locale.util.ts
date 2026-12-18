import { type AppLocaleCode, resolveAppLocale } from '@literaclubs/shared';

/** Resolves an HTTP `Accept-Language` header into one of `APP_LOCALES` (defaulting to `'en'`). */
export function resolveRequestLocale(acceptLanguage?: string): AppLocaleCode {
  return resolveAppLocale(acceptLanguage);
}
