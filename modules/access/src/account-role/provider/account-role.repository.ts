import type { Result, TransactionContext } from '@literaclubs/shared';
import type { AccountRole } from '../model';

export interface AccountRoleRepository {
  create(assignment: AccountRole, tx?: TransactionContext): Promise<Result<void>>;
  delete(accountId: string, roleId: string, tx?: TransactionContext): Promise<Result<void>>;
  deleteByRole(roleId: string, tx?: TransactionContext): Promise<Result<void>>;
  /** Only assignments of active roles. */
  findAll(tx?: TransactionContext): Promise<Result<AccountRole[]>>;
  /** Locks the role row until the transaction ends. */
  lockRole(roleId: string, tx: TransactionContext): Promise<Result<void>>;
}
