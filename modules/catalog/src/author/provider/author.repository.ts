import type { Result, TransactionContext } from '@literaclubs/shared';
import type { Author } from '../model';

export interface AuthorRepository {
  create(author: Author, tx?: TransactionContext): Promise<Result<void>>;
  /** The authors whose normalized name is any of `names` (see `CatalogTextNormalizer.personName`). */
  findByNormalizedNames(names: string[]): Promise<Result<Author[]>>;
}
