import type { Result, TransactionContext } from '@literaclubs/shared';
import type { AccessChange } from '../model';

export interface AccessChangeRepository {
  append(change: AccessChange, tx?: TransactionContext): Promise<Result<void>>;
}
