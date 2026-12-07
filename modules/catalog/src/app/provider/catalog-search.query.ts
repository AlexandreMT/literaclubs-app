import { Result } from '@literaclubs/shared';
import { OwnSearchHitDTO } from '../dto/catalog-search.dto';

// Reads the catalog's own works for a search, across work, work_author, author, work_external_ref and edition.
// Either `isbn13` (exact edition match) or the normalized `titleText` / `nameText` (title or author contains) is given.
export interface CatalogSearchQuery {
  execute(input: {
    titleText?: string;
    nameText?: string;
    isbn13?: string;
    limit: number;
  }): Promise<Result<OwnSearchHitDTO[]>>;
}
