import type { EditionFormat } from '../../edition/model/edition-format.enum';

/** An edition as a picker shows it; `publishedOn` is `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. */
export type EditionSummaryDTO = {
  editionId: string;
  workId: string;
  title: string;
  subtitle?: string;
  isbn13?: string;
  publisherName?: string;
  pageCount?: number;
  format: EditionFormat;
  language?: string;
  publishedOn?: string;
  coverUrl?: string;
  isDefault: boolean;
  unreviewed: boolean;
};
