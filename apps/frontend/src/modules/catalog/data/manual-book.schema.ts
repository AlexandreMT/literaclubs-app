import {
  AuthorName,
  CatalogErrors,
  CatalogTextNormalizer,
  Isbn,
  PageCount,
  WORK_AUTHORS_MAX,
  WorkTitle,
} from '@literaclubs/catalog';
import { Result } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';

export function parseManualAuthors(raw: string): string[] {
  return raw
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function parseManualPageCount(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === '' || !/^\d+$/.test(trimmed)) return undefined;
  return Number(trimmed);
}

export function looksLikeIsbn(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed === '') return false;
  if (Isbn.tryCreate(trimmed).isOk) return true;
  const cleaned = trimmed.replace(/[-\s]/g, '').toUpperCase();
  return /^(?:\d{9}[\dX]|97[89]\d{10})$/.test(cleaned);
}

const ManualWorkTitle = {
  tryCreate(value: string): Result<{ value: string }> {
    const title = WorkTitle.tryCreate(value);
    if (title.isFailure) return Result.fail(title.errors!);
    if (CatalogTextNormalizer.title(title.instance.value) === '') {
      return Result.fail(CatalogErrors.WORK_TITLE_TOO_SHORT);
    }
    return Result.ok({ value: title.instance.value });
  },
};

const ManualAuthors = {
  tryCreate(raw: string): Result<{ value: string }> {
    const names = parseManualAuthors(raw);
    if (names.length === 0) return Result.fail(CatalogErrors.WORK_AUTHOR_REQUIRED);
    if (names.length > WORK_AUTHORS_MAX) return Result.fail(CatalogErrors.WORK_AUTHORS_TOO_MANY);

    for (const name of names) {
      const parsed = AuthorName.tryCreate(name);
      if (parsed.isFailure) return Result.fail(parsed.errors!);
      if (CatalogTextNormalizer.personName(parsed.instance.value) === '') {
        return Result.fail(CatalogErrors.AUTHOR_NAME_TOO_SHORT);
      }
    }

    return Result.ok({ value: raw.trim() });
  },
};

const ManualPageCount = {
  tryCreate(raw: string): Result<{ value: string }> {
    const parsed = parseManualPageCount(raw);
    if (parsed === undefined) return Result.fail(CatalogErrors.EDITION_PAGE_COUNT_INVALID);
    const pageCount = PageCount.tryCreate(parsed);
    if (pageCount.isFailure) return Result.fail(pageCount.errors!);
    return Result.ok({ value: String(pageCount.instance.value) });
  },
};

export const manualBookSchema = v.defineObject({
  title: ManualWorkTitle,
  authors: ManualAuthors,
  pageCount: { vo: ManualPageCount, optional: true },
  isbn: { vo: Isbn, optional: true },
});

export type ManualBookFormData = v.infer<typeof manualBookSchema>;
