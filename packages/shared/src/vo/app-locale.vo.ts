import { Result, ValueObject, ValueObjectConfig } from '../base';

export const APP_LOCALES = ['pt-BR', 'en', 'es'] as const;
export const DEFAULT_APP_LOCALE = 'en' as const;

export type AppLocaleCode = (typeof APP_LOCALES)[number];

export const AppLocaleErrors = {
  INVALID_APP_LOCALE: 'INVALID_APP_LOCALE',
} as const;

const LOCALE_TAG_PATTERN = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/;

function normalizeAppLocale(value: unknown): AppLocaleCode | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/_/g, '-').toLowerCase();
  if (!LOCALE_TAG_PATTERN.test(trimmed)) return null;

  const [primary] = trimmed.split('-');
  if (primary === 'pt') return 'pt-BR';
  if (primary === 'es') return 'es';
  if (primary === 'en') return 'en';
  return null;
}

/** Supported interface and e-mail locale, normalized to a canonical `AppLocaleCode`. */
export class AppLocale extends ValueObject<AppLocaleCode, ValueObjectConfig> {
  private constructor(value: AppLocaleCode, config?: ValueObjectConfig) {
    super(value, config);
  }

  public static create(value: unknown, config?: ValueObjectConfig): AppLocale {
    const result = AppLocale.tryCreate(value, config);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  public static tryCreate(value: unknown, config?: ValueObjectConfig): Result<AppLocale> {
    const normalized = normalizeAppLocale(value);
    if (normalized === null) {
      return Result.fail(AppLocaleErrors.INVALID_APP_LOCALE);
    }
    return Result.ok(new AppLocale(normalized, config));
  }
}

function parseQuality(params: readonly string[]): number | null {
  let quality = 1;
  for (const rawParam of params) {
    const param = rawParam.trim();
    if (param === '') continue;
    const match = /^q\s*=\s*(.+)$/i.exec(param);
    if (!match) continue;
    const rawValue = match[1].trim();
    if (!/^(?:0(?:\.\d*)?|1(?:\.0*)?)$/.test(rawValue)) return null;
    quality = Number(rawValue);
  }
  return quality > 0 ? quality : null;
}

/**
 * Resolves a single locale candidate or HTTP `Accept-Language` header into a canonical `AppLocaleCode`.
 * Entries with `q=0` or invalid quality values outside `(0, 1]` are skipped; ties preserve original order.
 */
export function resolveAppLocale(
  input: string | null | undefined,
  fallback: AppLocaleCode = DEFAULT_APP_LOCALE,
): AppLocaleCode {
  if (typeof input !== 'string' || input.trim() === '') return fallback;

  const candidates: Array<{ locale: AppLocaleCode; quality: number; index: number }> = [];
  const entries = input.split(',');

  for (let index = 0; index < entries.length; index += 1) {
    const parts = entries[index].split(';');
    const tag = parts[0]?.trim() ?? '';
    if (tag === '') continue;
    const quality = parseQuality(parts.slice(1));
    if (quality === null) continue;
    const parsed = AppLocale.tryCreate(tag);
    if (parsed.isOk) {
      candidates.push({ locale: parsed.instance.value, quality, index });
    }
  }

  if (candidates.length === 0) return fallback;
  candidates.sort((a, b) => b.quality - a.quality || a.index - b.index);
  return candidates[0].locale;
}
