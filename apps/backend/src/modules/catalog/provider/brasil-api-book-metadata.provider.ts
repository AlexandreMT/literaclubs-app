import { Injectable } from '@nestjs/common';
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

const BASE_URL = 'https://brasilapi.com.br/api/isbn/v1';
// BrasilAPI answers 404 for an unknown ISBN and 400 for one it cannot read: neither is an outage.
const ABSENT_STATUSES = [400, 404];

type JsonObject = Record<string, unknown>;

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function toFormat(raw: unknown): EditionFormat | undefined {
  if (raw === 'PHYSICAL') return EditionFormat.PHYSICAL;
  if (raw === 'DIGITAL') return EditionFormat.EBOOK;
  return undefined;
}

@Injectable()
export class BrasilApiBookMetadata implements BookMetadataProvider {
  search(): Promise<Result<BookCandidate[]>> {
    return Promise.resolve(Result.ok([]));
  }

  async findByIsbn(isbn: Isbn): Promise<Result<BookCandidate | null>> {
    if (!isbn.isBrazilian) return Result.ok(null);

    const body = await fetchSourceJson(
      `${BASE_URL}/${isbn.isbn13}`,
      {},
      ABSENT_STATUSES,
    );
    if (body.isFailure) return body.withFail;
    if (typeof body.instance !== 'object' || body.instance === null)
      return Result.ok(null);

    const data = body.instance as JsonObject;
    const title = asString(data.title);
    if (!title) return Result.ok(null);

    const authors = Array.isArray(data.authors)
      ? data.authors.filter((name): name is string => typeof name === 'string')
      : [];
    const pageCount =
      typeof data.page_count === 'number' &&
      Number.isInteger(data.page_count) &&
      data.page_count > 0
        ? data.page_count
        : undefined;
    const year =
      typeof data.year === 'number' && Number.isInteger(data.year)
        ? String(data.year)
        : undefined;

    return Result.ok({
      source: {
        provider: ExternalProvider.BRASIL_API,
        externalId: isbn.isbn13,
      },
      work: { title, authors },
      edition: {
        title,
        subtitle: asString(data.subtitle),
        isbn13: isbn.isbn13,
        publisher: asString(data.publisher),
        pageCount,
        publishedOn: year,
        format: toFormat(data.format),
        coverUrl: asString(data.cover_url),
      },
    });
  }

  findByExternalId(ref: ExternalRef): Promise<Result<BookCandidate | null>> {
    if (ref.provider !== ExternalProvider.BRASIL_API)
      return Promise.resolve(Result.ok(null));
    const isbn = Isbn.tryCreate(ref.externalId);
    if (isbn.isFailure) return Promise.resolve(Result.ok(null));
    return this.findByIsbn(isbn.instance);
  }
}
