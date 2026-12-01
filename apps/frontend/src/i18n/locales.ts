export const LOCALES = ['pt-BR'] as const;
export const DEFAULT_LOCALE = 'pt-BR';
export const LOCALE_COOKIE = 'NEXT_LOCALE';
export type AppLocale = (typeof LOCALES)[number];
