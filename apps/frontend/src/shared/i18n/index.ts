import { DEFAULT_LOCALE, LOCALES, type AppLocale } from '@/i18n/locales';
import { MESSAGES } from '@/i18n/messages';
import { resolveLocale } from '@/i18n/resolve-locale';

/**
 * Error messages outside React (form validators, context guards).
 *
 * Codes are looked up in `errors` of the message files (`messages/<locale>.json`).
 * Components use next-intl (`useTranslations()` / `getTranslations()`) instead.
 */
export type MessageParams = Record<string, string | number>;

type ErrorDictionary = Record<string, string | undefined>;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** `alias.invalid` → `ALIAS_INVALID`, the key under `errors` in the message files. */
export function toErrorKey(code: string): string {
  return code.replace(/[.-]/g, '_').toUpperCase();
}

function currentLocale(locale?: string): AppLocale {
  const documentLocale = typeof document !== 'undefined' ? document.documentElement?.lang : undefined;
  return resolveLocale(locale ?? (documentLocale || undefined), LOCALES, DEFAULT_LOCALE) as AppLocale;
}

function errorsFor(locale: AppLocale): ErrorDictionary {
  return MESSAGES[locale].errors as ErrorDictionary;
}

// `{name, select, a {text} other {text}}`: the options hold plain text, never nested placeholders.
const SELECT_PATTERN = /\{(\w+),\s*select,((?:\s*\w+\s*\{[^{}]*\})+)\s*\}/g;
const SELECT_OPTION_PATTERN = /(\w+)\s*\{([^{}]*)\}/g;

/** Replaces `{param}` placeholders and `{param, select, ...}` choices; error messages use no plural syntax. */
function formatMessage(template: string, params?: MessageParams): string {
  if (!params) return template;

  const selected = template.replace(SELECT_PATTERN, (choice, name: string, options: string) => {
    const value = params[name];
    if (value === undefined) return choice;
    const entries = [...options.matchAll(SELECT_OPTION_PATTERN)].map((match) => [match[1], match[2]] as const);
    return (entries.find(([key]) => key === String(value)) ?? entries.find(([key]) => key === 'other'))?.[1] ?? choice;
  });

  return selected.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    const value = params[name];
    return value === undefined ? placeholder : String(value);
  });
}

export function getMessage(code: string, options?: { locale?: string; params?: MessageParams }): string {
  const errors = errorsFor(currentLocale(options?.locale));
  const message = errors[toErrorKey(code)];

  if (message) {
    return formatMessage(message, options?.params);
  }

  return formatMessage(errors.UNKNOWN_ERROR_CODE ?? code, { code });
}

function translateKnownMessageOrKeepRaw(message: string, locale: AppLocale): string {
  return errorsFor(locale)[toErrorKey(message)] ?? message;
}

function extractStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

export function getErrorMessage(error: unknown, options?: { locale?: string }): string {
  const locale = currentLocale(options?.locale);

  if (typeof error === 'string') {
    return translateKnownMessageOrKeepRaw(error, locale);
  }

  if (isObject(error)) {
    const topLevelErrors = extractStringArray(error.errors);
    if (topLevelErrors.length > 0) {
      return topLevelErrors.map((code) => getMessage(code, { locale })).join(', ');
    }

    if (isObject(error.response)) {
      const data = error.response.data;

      if (isObject(data)) {
        const dataErrors = extractStringArray(data.errors);
        if (dataErrors.length > 0) {
          return dataErrors.map((code) => getMessage(code, { locale })).join(', ');
        }

        const dataMessages = extractStringArray(data.message);
        if (dataMessages.length > 0) {
          return dataMessages.map((message) => translateKnownMessageOrKeepRaw(message, locale)).join(', ');
        }

        if (typeof data.message === 'string') {
          return translateKnownMessageOrKeepRaw(data.message, locale);
        }
      }
    }
  }

  if (error instanceof Error) {
    return translateKnownMessageOrKeepRaw(error.message, locale);
  }

  return errorsFor(locale).DEFAULT_API_ERROR ?? '';
}
