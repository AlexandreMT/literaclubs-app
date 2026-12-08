import {
  LibraryErrors,
  QUOTE_TEXT_MAX_LENGTH,
  QuoteText,
  RATING_MAX,
  RATING_MIN,
  TOTAL_PAGES_MAX,
  type Visibility,
} from '@literaclubs/library';
import { Result } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';
import { getMessage } from '@/shared/i18n';

const VISIBILITY_VALUES = ['private', 'public'] as const;

export type VisibilityValue = `${Visibility}`;

/** Max quote length mirrored from `@literaclubs/library` so client components avoid runtime domain imports. */
export const QUOTE_MAX_LENGTH = QUOTE_TEXT_MAX_LENGTH;

/** Allowed 1..5 rating options derived from `@literaclubs/library` constants. */
export const RATING_VALUES: readonly number[] = Array.from(
  { length: RATING_MAX - RATING_MIN + 1 },
  (_, index) => RATING_MIN + index,
);

/** Parses a positive integer page input (1..TOTAL_PAGES_MAX) for a quote, returning `undefined` for empty or invalid values. */
export function parseQuotePage(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === '' || !/^\d+$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= TOTAL_PAGES_MAX ? parsed : undefined;
}

const QuotePageField = {
  tryCreate(raw: string): Result<{ value: string }> {
    if (typeof raw !== 'string') return Result.fail(LibraryErrors.QUOTE_PAGE_INVALID);
    const parsed = parseQuotePage(raw);
    if (parsed === undefined) {
      return Result.fail(LibraryErrors.QUOTE_PAGE_INVALID);
    }
    return Result.ok({ value: String(parsed) });
  },
};

const VisibilityField = {
  tryCreate(raw: VisibilityValue): Result<{ value: VisibilityValue }> {
    if (typeof raw === 'string' && (VISIBILITY_VALUES as readonly string[]).includes(raw)) {
      return Result.ok({ value: raw });
    }
    return Result.fail(LibraryErrors.VISIBILITY_INVALID);
  },
};

/** Builds the `v`-powered form schema for creating or editing a book quote, checking optional `totalPages`. */
export function createQuoteFormSchema(options?: { totalPages?: number }) {
  const totalPages = options?.totalPages;

  return v
    .defineObject({
      text: { vo: QuoteText, optional: true },
      page: { vo: QuotePageField, optional: true },
      visibility: VisibilityField,
    })
    .refine((data) => Boolean(data.text), {
      field: 'text',
      message: getMessage(LibraryErrors.QUOTE_TEXT_REQUIRED),
    })
    .refine((data) => Boolean(data.page), {
      field: 'page',
      message: getMessage(LibraryErrors.QUOTE_PAGE_INVALID),
    })
    .refine(
      (data) => {
        if (!data.page || totalPages === undefined) return true;
        const page = parseQuotePage(data.page);
        return page !== undefined && page <= totalPages;
      },
      {
        field: 'page',
        message: getMessage(LibraryErrors.QUOTE_PAGE_OVER_TOTAL),
      },
    );
}

export type QuoteFormData = v.infer<ReturnType<typeof createQuoteFormSchema>>;
