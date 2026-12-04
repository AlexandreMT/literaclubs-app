export const LOCALES = ['pt-BR'] as const;
export const DEFAULT_LOCALE = 'pt-BR';
export const LOCALE_COOKIE = 'NEXT_LOCALE';
export type AppLocale = (typeof LOCALES)[number];

/** The zone instants are shown in (stored in UTC, converted only for display): next-intl's `timeZone` on server and client. */
export const DISPLAY_TIME_ZONE = 'America/Sao_Paulo';
