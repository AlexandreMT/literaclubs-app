import type { Result, TransactionContext } from '@literaclubs/shared';
import type { ExternalRef } from '../../record';
import type { Edition } from '../model/edition.entity';

export interface EditionRepository {
  /** Fails with EDITION_ALREADY_EXISTS when the ISBN-13 or the source ref is already taken. */
  create(edition: Edition, tx?: TransactionContext): Promise<Result<void>>;
  findById(id: string): Promise<Result<Edition | null>>;
  findByIsbn13(isbn13: string): Promise<Result<Edition | null>>;
  /** The edition imported from this external ref. */
  findBySource(ref: ExternalRef): Promise<Result<Edition | null>>;
}
