import { Result } from '@literaclubs/shared';
import { ExternalProvider, ExternalRef } from '../../record';
import { EditionFormat } from '../model/edition-format.enum';
import { Isbn } from '../model/isbn.vo';

export interface BookCandidate {
  source: { provider: ExternalProvider; externalId: string };
  work: { title: string; authors: string[]; originalLanguage?: string; externalWorkId?: string };
  edition: {
    title: string;
    subtitle?: string;
    isbn10?: string;
    isbn13?: string;
    publisher?: string;
    pageCount?: number;
    language?: string;
    publishedOn?: string; // a PartialDate string: YYYY, YYYY-MM or YYYY-MM-DD
    format?: EditionFormat;
    coverUrl?: string;
  };
}

export interface BookMetadataProvider {
  search(query: string, limit: number): Promise<Result<BookCandidate[]>>;
  findByIsbn(isbn: Isbn): Promise<Result<BookCandidate | null>>;
  findByExternalId(ref: ExternalRef): Promise<Result<BookCandidate | null>>; // edition ref of the source itself
}
