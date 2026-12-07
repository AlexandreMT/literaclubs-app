import { CatalogTextNormalizer } from '../../record';
import type { Edition } from '../../edition';
import type { Work } from '../../work';

/** What the catalog already holds for a candidate, looked up by the use case. */
export type WorkMatchLookups = {
  editionByIsbn: Edition | null;
  workByExternalRef: Work | null;
  workByTitleAndAuthor: Work | null;
};

export type WorkMatch =
  { kind: 'existing_edition'; edition: Edition } | { kind: 'existing_work'; work: Work } | { kind: 'new_work' };

export class WorkMatching {
  /** The first match wins, in this order: the ISBN, the source's own work id, then title and first author. */
  static decide(lookups: WorkMatchLookups): WorkMatch {
    if (lookups.editionByIsbn !== null) return { kind: 'existing_edition', edition: lookups.editionByIsbn };
    if (lookups.workByExternalRef !== null) return { kind: 'existing_work', work: lookups.workByExternalRef };
    if (lookups.workByTitleAndAuthor !== null) return { kind: 'existing_work', work: lookups.workByTitleAndAuthor };
    return { kind: 'new_work' };
  }

  /** The title and first author a repository looks works up by; no key for the author when none is named. */
  static keyOf(title: string, authors: string[]): { normalizedTitle: string; normalizedFirstAuthor: string | null } {
    const first = authors.length > 0 ? CatalogTextNormalizer.personName(authors[0] ?? '') : '';
    return { normalizedTitle: CatalogTextNormalizer.title(title), normalizedFirstAuthor: first === '' ? null : first };
  }
}
