import en from '../../messages/en.json';
import es from '../../messages/es.json';
import ptBR from '../../messages/pt-BR.json';

export const MESSAGES = {
  'pt-BR': ptBR,
  en,
  es,
};

/**
 * Top-level message groups that client components read through `useTranslations()`. Only these
 * go to `NextIntlClientProvider`, so every RSC payload stops carrying the whole catalog.
 * `errors`, `landing`, `siteFooter` and `metadata` stay out: server components read them with `getTranslations()`,
 * and client code reads `errors` through `getErrorMessage` (`@/shared/i18n`), which imports `MESSAGES`.
 * A client component that reads a new group needs it added here.
 */
export const CLIENT_MESSAGE_GROUPS = [
  'common',
  'auth',
  'dashboard',
  'shell',
  'components',
  'errorPage',
  'access',
  'admin',
  'siteHeader',
  'profile',
  'confirmEmail',
  'library',
  'catalog',
  'club',
  'goals',
] as const;

export function pickClientMessages<T extends Record<string, unknown>>(messages: T): Partial<T> {
  const entries = CLIENT_MESSAGE_GROUPS.filter((group) => group in messages).map((group) => [group, messages[group]]);
  return Object.fromEntries(entries) as Partial<T>;
}
