import type { Result, TransactionContext } from '@literaclubs/shared';
import type { ExternalRef } from '../../record';
import type { Work } from '../model';

export interface WorkRepository {
  /** Fails with WORK_ALREADY_EXISTS when one of the work's external refs is already taken by another work. */
  create(work: Work, tx?: TransactionContext): Promise<Result<void>>;
  /** Writes the work with its author links and external refs as they are now. */
  update(work: Work, tx?: TransactionContext): Promise<Result<void>>;
  findById(id: string): Promise<Result<Work | null>>;
  /** The work that carries this ref among its external refs. */
  findByExternalRef(ref: ExternalRef): Promise<Result<Work | null>>;
  /** The work with this normalized title whose first author has this normalized name (see `CatalogTextNormalizer`). */
  findByTitleAndFirstAuthor(normalizedTitle: string, normalizedFirstAuthor: string): Promise<Result<Work | null>>;
}
