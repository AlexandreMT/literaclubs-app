import type { ExternalRef } from '../../record';

/** A work of the catalog that matches a search, with the keys the merger compares external candidates on. */
export type OwnSearchHitDTO = {
  workId: string;
  title: string;
  authors: string[];
  normalizedTitle: string;
  normalizedFirstAuthor: string | null;
  externalWorkIds: string[];
  isbn13s: string[];
  year?: number;
  coverUrl?: string;
  pageCount?: number;
  unreviewed: boolean;
};

/** One search row: a work of the catalog (`workId`) or a book only the external source knows (`external`). */
export type CatalogSearchRowDTO = {
  origin: 'catalog' | 'external';
  workId?: string;
  external?: ExternalRef;
  title: string;
  authors: string[];
  year?: number;
  coverUrl?: string;
  pageCount?: number;
  unreviewed: boolean;
};

/** The search answer; `externalUnavailable` is true when the source failed and only catalog rows are shown. */
export type CatalogSearchDTO = {
  rows: CatalogSearchRowDTO[];
  externalUnavailable: boolean;
};
