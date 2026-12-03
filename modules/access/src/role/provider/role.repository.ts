import type { Result, TransactionContext } from '@literaclubs/shared';
import type { Role } from '../model';

export interface RoleRepository {
  create(role: Role, tx?: TransactionContext): Promise<Result<void>>;
  /** Active roles only; a uuid finds by id, anything else by key. */
  findByRef(ref: string, tx?: TransactionContext): Promise<Result<Role | null>>;
  findActive(tx?: TransactionContext): Promise<Result<Role[]>>;
  /** Fails with ROLE_VERSION_CONFLICT when the stored version is not expectedVersion. */
  update(role: Role, expectedVersion: number, tx?: TransactionContext): Promise<Result<void>>;
}
