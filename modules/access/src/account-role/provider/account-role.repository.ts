import type { Result, TransactionContext } from '@literaclubs/shared';
import type { AccountRole } from '../model';

export interface AccountRoleRepository {
  /**
   * Stores the assignment unless the account already holds the role (a concurrent assign landed first), and answers
   * whether it stored it. Holding it already is not a failure.
   */
  createUnlessHeld(assignment: AccountRole, tx?: TransactionContext): Promise<Result<boolean>>;
  delete(accountId: string, roleId: string, tx?: TransactionContext): Promise<Result<void>>;
  deleteByRole(roleId: string, tx?: TransactionContext): Promise<Result<void>>;
  /** Only assignments of active roles. */
  findAll(tx?: TransactionContext): Promise<Result<AccountRole[]>>;
  /** Locks the role row until the transaction ends. */
  lockRole(roleId: string, tx: TransactionContext): Promise<Result<void>>;
}
