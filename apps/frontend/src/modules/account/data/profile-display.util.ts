import type { MyProfileDTO } from '@literaclubs/account';
import { COUNTRY_CODES, LANGUAGE_CODES } from '@literaclubs/shared';

// Pure display helpers for the profile page. Names come from the runtime's CLDR data (`Intl`) in the
// active locale, so the country and language lists need no message entries.

export type DisplayOption = { value: string; label: string };

/** The avatar letters: first letter of the first and of the last word ("Maria da Silva Souza" → "MS"). */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const first = words[0];
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  return [first, last].map((word) => (word ? ([...word][0] ?? '').toLocaleUpperCase() : '')).join('');
}

/** "Cidade, País", leaving out what is empty; `null` when both are. */
export function placeOf(profile: Pick<MyProfileDTO, 'city' | 'countryCode'>, locale: string): string | null {
  const country = profile.countryCode ? countryNameOf(profile.countryCode, locale) : null;
  const parts = [profile.city, country].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(', ') : null;
}

/** The languages inside a sentence: lower-cased names joined by the locale's "e" ("português e espanhol"). */
export function languagesListOf(codes: string[], locale: string): string {
  const names = codes.map((code) => languageNameOf(code, locale).toLocaleLowerCase(locale));
  return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(names);
}

/** Every ISO 3166-1 code with its name, in the locale's alphabetical order. */
export function countryOptions(locale: string): DisplayOption[] {
  const names = new Intl.DisplayNames(locale, { type: 'region' });
  return sortedByLabel(
    COUNTRY_CODES.map((code) => ({ value: code, label: names.of(code) ?? code })),
    locale,
  );
}

/** Every ISO 639-1 code with its name as a list label (first letter upper-cased), in alphabetical order. */
export function languageOptions(locale: string): DisplayOption[] {
  const names = new Intl.DisplayNames(locale, { type: 'language' });
  return sortedByLabel(
    LANGUAGE_CODES.map((code) => ({ value: code, label: capitalized(names.of(code) ?? code, locale) })),
    locale,
  );
}

function countryNameOf(code: string, locale: string): string {
  return new Intl.DisplayNames(locale, { type: 'region' }).of(code) ?? code;
}

function languageNameOf(code: string, locale: string): string {
  return new Intl.DisplayNames(locale, { type: 'language' }).of(code) ?? code;
}

function capitalized(text: string, locale: string): string {
  const [first = '', ...rest] = [...text];
  return first.toLocaleUpperCase(locale) + rest.join('');
}

function sortedByLabel(options: DisplayOption[], locale: string): DisplayOption[] {
  const collator = new Intl.Collator(locale);
  return options.sort((a, b) => collator.compare(a.label, b.label));
}
