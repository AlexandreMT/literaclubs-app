import { APP_LOCALES, type AppLocaleCode, DEFAULT_APP_LOCALE } from '@literaclubs/shared';

export const LOCALES = APP_LOCALES;
export const DEFAULT_LOCALE = DEFAULT_APP_LOCALE;
export const LOCALE_COOKIE = 'NEXT_LOCALE';
export const LOCALE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;
export type AppLocale = AppLocaleCode;

/** The zone instants are shown in (stored in UTC, converted only for display): next-intl's `timeZone` on server and client. */
export const DISPLAY_TIME_ZONE = 'America/Sao_Paulo';
