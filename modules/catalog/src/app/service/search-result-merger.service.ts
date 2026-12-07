import type { BookCandidate } from '../../edition';
import { WorkMatching } from './work-matching.service';
import type { CatalogSearchRowDTO, OwnSearchHitDTO } from '../dto/catalog-search.dto';

/** Merges the catalog's own hits with the source's candidates: own rows first, a book known to both shows once. */
export class SearchResultMerger {
  static merge(own: OwnSearchHitDTO[], external: BookCandidate[], totalLimit: number): CatalogSearchRowDTO[] {
    const known = {
      isbn13s: new Set(own.flatMap((hit) => hit.isbn13s)),
      workIds: new Set(own.flatMap((hit) => hit.externalWorkIds)),
      keys: new Set(own.map((hit) => SearchResultMerger.keyText(hit.normalizedTitle, hit.normalizedFirstAuthor))),
    };
    const seenWorkIds = new Set<string>();
    const rows = own.map(SearchResultMerger.ownRow);

    for (const candidate of external) {
      if (SearchResultMerger.isKnown(candidate, known) || SearchResultMerger.repeats(candidate, seenWorkIds)) continue;
      rows.push(SearchResultMerger.externalRow(candidate));
    }
    return rows.slice(0, totalLimit);
  }

  private static ownRow(hit: OwnSearchHitDTO): CatalogSearchRowDTO {
    return {
      origin: 'catalog',
      workId: hit.workId,
      title: hit.title,
      authors: hit.authors,
      year: hit.year,
      coverUrl: hit.coverUrl,
      pageCount: hit.pageCount,
      unreviewed: hit.unreviewed,
    };
  }

  private static externalRow(candidate: BookCandidate): CatalogSearchRowDTO {
    const year = candidate.edition.publishedOn ? Number(candidate.edition.publishedOn.slice(0, 4)) : undefined;
    return {
      origin: 'external',
      external: candidate.source,
      title: candidate.work.title,
      authors: candidate.work.authors,
      year: year !== undefined && Number.isInteger(year) ? year : undefined,
      coverUrl: candidate.edition.coverUrl,
      pageCount: candidate.edition.pageCount,
      unreviewed: false,
    };
  }

  private static isKnown(
    candidate: BookCandidate,
    known: { isbn13s: Set<string>; workIds: Set<string>; keys: Set<string> },
  ): boolean {
    const { isbn13 } = candidate.edition;
    const { externalWorkId } = candidate.work;
    if (isbn13 !== undefined && known.isbn13s.has(isbn13)) return true;
    if (externalWorkId !== undefined && known.workIds.has(externalWorkId)) return true;
    const key = WorkMatching.keyOf(candidate.work.title, candidate.work.authors);
    return known.keys.has(SearchResultMerger.keyText(key.normalizedTitle, key.normalizedFirstAuthor));
  }

  // Remembers the candidate's work id and says whether an earlier external row already carried it.
  private static repeats(candidate: BookCandidate, seen: Set<string>): boolean {
    const { externalWorkId } = candidate.work;
    if (externalWorkId === undefined) return false;
    if (seen.has(externalWorkId)) return true;
    seen.add(externalWorkId);
    return false;
  }

  private static keyText(normalizedTitle: string, normalizedFirstAuthor: string | null): string {
    return JSON.stringify([normalizedTitle, normalizedFirstAuthor]);
  }
}
