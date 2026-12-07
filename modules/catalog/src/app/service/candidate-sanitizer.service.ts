import { LanguageCode, PartialDate, Result } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { EXTERNAL_ID_MAX_LENGTH, WORK_AUTHORS_MAX } from '../../catalog.constant';
import { AuthorName } from '../../author';
import {
  BookCandidate,
  CoverUrl,
  EditionFormat,
  EditionProps,
  EditionSubtitle,
  EditionTitle,
  Isbn,
  PageCount,
  PublisherName,
} from '../../edition';
import { CatalogTextNormalizer, ExternalRef } from '../../record';
import { WorkTitle } from '../../work';

export type SanitizedCandidate = {
  source: ExternalRef;
  work: { title: string; authors: string[]; originalLanguage?: string; externalWorkId?: string };
  edition: Omit<
    EditionProps,
    'id' | 'workId' | 'reviewStatus' | 'source' | 'createdBy' | 'createdAt' | 'updatedAt' | 'deletedAt'
  >;
};

// The value of an optional field, or undefined when it is missing or invalid: bad external data is dropped.
function keep<T>(raw: string | undefined, tryCreate: (text: string) => Result<T>): T | undefined {
  if (typeof raw !== 'string') return undefined;
  const result = tryCreate(raw);
  return result.isFailure ? undefined : result.instance;
}

function isUsableExternalId(raw: unknown): raw is string {
  return typeof raw === 'string' && raw.trim() !== '' && raw.trim().length <= EXTERNAL_ID_MAX_LENGTH;
}

function sanitizeAuthors(raw: string[]): string[] {
  const seen = new Set<string>();
  const authors: string[] = [];
  for (const name of Array.isArray(raw) ? raw : []) {
    const author = keep(name, (text) => AuthorName.tryCreate(text));
    const key = author === undefined ? '' : CatalogTextNormalizer.personName(author.value);
    if (author === undefined || key === '' || seen.has(key)) continue;
    seen.add(key);
    authors.push(author.value);
  }
  return authors.slice(0, WORK_AUTHORS_MAX);
}

// An ISBN-13 wins over a disagreeing ISBN-10; a lone valid ISBN-10 also gives the ISBN-13.
function sanitizeIsbns(rawIsbn10?: string, rawIsbn13?: string): { isbn10?: string; isbn13?: string } {
  const ten = keep(rawIsbn10, Isbn.tryCreate);
  const thirteen = keep(rawIsbn13, Isbn.tryCreate);
  if (thirteen !== undefined && ten !== undefined && thirteen.isbn13 !== ten.isbn13) {
    return { isbn13: thirteen.isbn13 };
  }
  return { isbn10: ten?.isbn10, isbn13: (thirteen ?? ten)?.isbn13 };
}

function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined)) as T;
}

/** Turns what a source returned into what the catalog accepts: bad optional fields are dropped, never fatal. */
export class CandidateSanitizer {
  /** Only a book without a usable title, author or source id is refused (EXTERNAL_BOOK_INCOMPLETE). */
  static sanitize(candidate: BookCandidate): Result<SanitizedCandidate> {
    const title = keep(candidate.work.title, (text) => WorkTitle.tryCreate(text));
    const authors = sanitizeAuthors(candidate.work.authors);
    if (title === undefined || authors.length === 0 || !isUsableExternalId(candidate.source.externalId)) {
      return Result.fail(CatalogErrors.EXTERNAL_BOOK_INCOMPLETE);
    }

    const source = { provider: candidate.source.provider, externalId: candidate.source.externalId.trim() };
    const externalWorkId = isUsableExternalId(candidate.work.externalWorkId)
      ? candidate.work.externalWorkId.trim()
      : undefined;
    const work = withoutUndefined({
      title: title.value,
      authors,
      originalLanguage: keep(candidate.work.originalLanguage, LanguageCode.tryCreate)?.value,
      externalWorkId,
    });

    const raw = candidate.edition;
    const format = Object.values(EditionFormat).find((item) => item === raw.format);
    const edition = withoutUndefined({
      title: (keep(raw.title, (text) => EditionTitle.tryCreate(text)) ?? title).value,
      subtitle: keep(raw.subtitle, (text) => EditionSubtitle.tryCreate(text))?.value,
      ...sanitizeIsbns(raw.isbn10, raw.isbn13),
      publisherName: keep(raw.publisher, (text) => PublisherName.tryCreate(text))?.value,
      pageCount: typeof raw.pageCount === 'number' ? PageCount.tryCreate(raw.pageCount).instance?.value : undefined,
      format,
      language: keep(raw.language, LanguageCode.tryCreate)?.value,
      publishedOn: keep(raw.publishedOn, PartialDate.tryCreate)?.value,
      coverUrl: keep(raw.coverUrl, CoverUrl.tryCreate)?.value,
    });

    return Result.ok({ source, work, edition });
  }
}
