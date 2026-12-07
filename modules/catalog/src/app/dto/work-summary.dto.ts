/** A work as a list shows it: its authors and, when it has one, the default edition's cover, pages and year. */
export type WorkSummaryDTO = {
  workId: string;
  title: string;
  authors: string[];
  unreviewed: boolean;
  defaultEdition: {
    editionId: string;
    coverUrl?: string;
    pageCount?: number;
    publishedYear?: number;
  } | null;
};
