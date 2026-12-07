import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BookCandidate,
  BookMetadataProvider,
  EditionFormat,
  ExternalProvider,
  ExternalRef,
  Isbn,
} from '@literaclubs/catalog';
import { Result } from '@literaclubs/shared';
import { fetchSourceJson } from './source-http.provider';

const BASE_URL = 'https://openlibrary.org';
const COVERS_URL = 'https://covers.openlibrary.org/b/id';
const SEARCH_FIELDS =
  'key,title,author_name,first_publish_year,cover_i,cover_edition_key,number_of_pages_median,editions,editions.key,editions.isbn,editions.title';
const EDITION_ID_PATTERN = /^OL\d+M$/;
const WORK_ID_PATTERN = /^OL\d+W$/;
const AUTHOR_ID_PATTERN = /^OL\d+A$/;
const MAX_AUTHORS = 5;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_PATTERN = /\b(\d{4})\b/;

const LANGUAGES: Record<string, string> = {
  por: 'pt',
  eng: 'en',
  spa: 'es',
  fre: 'fr',
  ger: 'de',
  ita: 'it',
  jpn: 'ja',
  rus: 'ru',
  chi: 'zh',
  lat: 'la',
};

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as JsonObject)
    : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function asStrings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function asObjects(value: unknown): JsonObject[] {
  return Array.isArray(value)
    ? value.filter((item): item is JsonObject => asObject(item) !== undefined)
    : [];
}

function idFromKey(key: unknown, prefix: string): string | undefined {
  const text = asString(key);
  return text?.startsWith(prefix) ? text.slice(prefix.length) : undefined;
}

function coverUrl(id: unknown, size: 'M' | 'L'): string | undefined {
  return typeof id === 'number' && Number.isInteger(id) && id > 0
    ? `${COVERS_URL}/${id}-${size}.jpg`
    : undefined;
}

function toPublishedOn(raw: unknown): string | undefined {
  if (typeof raw === 'number') return String(raw);
  const text = asString(raw)?.trim();
  if (!text) return undefined;
  if (ISO_DATE_PATTERN.test(text)) return text;
  return YEAR_PATTERN.exec(text)?.[1];
}

function toLanguage(languages: unknown): string | undefined {
  const code = idFromKey(asObjects(languages)[0]?.key, '/languages/');
  return code ? LANGUAGES[code] : undefined;
}

function toFormat(raw: unknown): EditionFormat | undefined {
  const text = asString(raw)?.toLowerCase();
  if (!text) return undefined;
  if (text.includes('paperback') || text.includes('hardcover'))
    return EditionFormat.PHYSICAL;
  if (text.includes('ebook') || text.includes('e-book'))
    return EditionFormat.EBOOK;
  if (text.includes('audio')) return EditionFormat.AUDIOBOOK;
  return undefined;
}

function pageCountOf(raw: unknown): number | undefined {
  return typeof raw === 'number' && Number.isInteger(raw) && raw > 0
    ? raw
    : undefined;
}

function pickIsbns(values: string[]): { isbn13?: string; isbn10?: string } {
  const clean = values.map((value) => value.replace(/[-\s]/g, ''));
  return {
    isbn13: clean.find((value) => value.length === 13),
    isbn10: clean.find((value) => value.length === 10),
  };
}

@Injectable()
export class OpenLibraryBookMetadata implements BookMetadataProvider {
  constructor(private readonly config: ConfigService) {}

  async search(query: string, limit: number): Promise<Result<BookCandidate[]>> {
    const url = `${BASE_URL}/search.json?q=${encodeURIComponent(query)}&limit=${limit}&fields=${SEARCH_FIELDS}`;
    const body = await this.get(url);
    if (body.isFailure) return body.withFail;

    const rows = asObjects(asObject(body.instance)?.docs);
    const candidates = rows.flatMap(
      (row) => this.candidateFromSearchRow(row) ?? [],
    );
    return Result.ok(candidates);
  }

  async findByIsbn(isbn: Isbn): Promise<Result<BookCandidate | null>> {
    const edition = await this.get(`${BASE_URL}/isbn/${isbn.isbn13}.json`);
    if (edition.isFailure) return edition.withFail;
    return this.candidateFromEdition(asObject(edition.instance), isbn.isbn13);
  }

  async findByExternalId(
    ref: ExternalRef,
  ): Promise<Result<BookCandidate | null>> {
    if (
      ref.provider !== ExternalProvider.OPEN_LIBRARY ||
      !EDITION_ID_PATTERN.test(ref.externalId)
    ) {
      return Result.ok(null);
    }
    const edition = await this.get(`${BASE_URL}/books/${ref.externalId}.json`);
    if (edition.isFailure) return edition.withFail;
    return this.candidateFromEdition(asObject(edition.instance));
  }

  private get(url: string): Promise<Result<unknown | null>> {
    const contact = this.config.get<string>('OPEN_LIBRARY_CONTACT');
    const userAgent = contact
      ? `LiteraClubs/1.0 (${contact})`
      : 'LiteraClubs/1.0';
    return fetchSourceJson(url, { 'User-Agent': userAgent });
  }

  // The representative edition: cover_edition_key, else the first with an ISBN-13, else the first.
  private candidateFromSearchRow(row: JsonObject): BookCandidate | undefined {
    const title = asString(row.title);
    const workId = idFromKey(row.key, '/works/');
    if (!title) return undefined;

    const docs = asObjects(asObject(row.editions)?.docs);
    const coverEditionKey = asString(row.cover_edition_key);
    const doc = coverEditionKey
      ? docs.find(
          (candidate) =>
            idFromKey(candidate.key, '/books/') === coverEditionKey,
        )
      : (docs.find(
          (candidate) => pickIsbns(asStrings(candidate.isbn)).isbn13,
        ) ?? docs[0]);
    const editionId = coverEditionKey ?? idFromKey(doc?.key, '/books/');
    if (!editionId) return undefined;

    const isbns = pickIsbns(asStrings(doc?.isbn));
    return {
      source: {
        provider: ExternalProvider.OPEN_LIBRARY,
        externalId: editionId,
      },
      work: {
        title,
        authors: asStrings(row.author_name),
        externalWorkId: workId,
      },
      edition: {
        title,
        isbn10: isbns.isbn10,
        isbn13: isbns.isbn13,
        pageCount: pageCountOf(row.number_of_pages_median),
        publishedOn: toPublishedOn(row.first_publish_year),
        coverUrl: coverUrl(row.cover_i, 'M'),
      },
    };
  }

  private async candidateFromEdition(
    edition: JsonObject | undefined,
    queriedIsbn13?: string,
  ): Promise<Result<BookCandidate | null>> {
    const editionId = idFromKey(edition?.key, '/books/');
    const title = asString(edition?.title);
    if (!edition || !editionId || !title) return Result.ok(null);

    const workId = idFromKey(asObjects(edition.works)[0]?.key, '/works/');
    let work: JsonObject | undefined;
    if (workId && WORK_ID_PATTERN.test(workId)) {
      const workBody = await this.get(`${BASE_URL}/works/${workId}.json`);
      if (workBody.isFailure) return workBody.withFail;
      work = asObject(workBody.instance);
    }

    const authorKeys = this.authorIds(edition, work);
    const names = await Promise.all(
      authorKeys.map((id) => this.authorName(id)),
    );
    const failed = names.find((name) => name.isFailure);
    if (failed) return failed.withFail;

    const isbn10Raw = asStrings(edition.isbn_10)[0];
    let isbn13 = asStrings(edition.isbn_13)[0] ?? queriedIsbn13;
    if (!isbn13 && isbn10Raw) {
      const converted = Isbn.tryCreate(isbn10Raw);
      if (converted.isOk) isbn13 = converted.instance.isbn13;
    }

    return Result.ok({
      source: {
        provider: ExternalProvider.OPEN_LIBRARY,
        externalId: editionId,
      },
      work: {
        title: asString(work?.title) ?? title,
        authors: names.flatMap((name) => name.instance ?? []),
        externalWorkId: work ? workId : undefined,
      },
      edition: {
        title,
        subtitle: asString(edition.subtitle),
        isbn10: isbn10Raw,
        isbn13,
        publisher: asStrings(edition.publishers)[0],
        pageCount: pageCountOf(edition.number_of_pages),
        language: toLanguage(edition.languages),
        publishedOn: toPublishedOn(edition.publish_date),
        format: toFormat(edition.physical_format),
        coverUrl: coverUrl(asArrayFirst(edition.covers), 'L'),
      },
    });
  }

  private authorIds(
    edition: JsonObject,
    work: JsonObject | undefined,
  ): string[] {
    const fromEdition = asObjects(edition.authors).map((author) =>
      idFromKey(author.key, '/authors/'),
    );
    const fromWork = asObjects(work?.authors).map((role) =>
      idFromKey(asObject(role.author)?.key, '/authors/'),
    );
    const ids = (fromEdition.some(Boolean) ? fromEdition : fromWork).flatMap(
      (id) => (id && AUTHOR_ID_PATTERN.test(id) ? id : []),
    );
    return ids.slice(0, MAX_AUTHORS);
  }

  private async authorName(id: string): Promise<Result<string | null>> {
    const body = await this.get(`${BASE_URL}/authors/${id}.json`);
    if (body.isFailure) return body.withFail;
    return Result.ok(asString(asObject(body.instance)?.name) ?? null);
  }
}

function asArrayFirst(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : undefined;
}
