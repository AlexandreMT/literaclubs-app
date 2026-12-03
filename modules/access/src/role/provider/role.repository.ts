import type { Result, TransactionContext } from '@literaclubs/shared';
import type { Role } from '../model';

export interface RoleRepository {
  create(role: Role, tx?: TransactionContext): Promise<Result<void>>;
  /** Active roles only; a uuid finds by id, anything else by key. */
  findByRef(ref: string, tx?: TransactionContext): Promise<Result<Role | null>>;
  findActive(tx?: TransactionContext): Promise<Result<Role[]>>;
  /**
   * Writes only over a stored role that is not deleted and is still at expectedVersion (a soft delete is written
   * through here as well). Fails with ROLE_NOT_FOUND when the stored role is missing or already deleted, and with
   * ROLE_VERSION_CONFLICT when its version is not expectedVersion.
   */
  update(role: Role, expectedVersion: number, tx?: TransactionContext): Promise<Result<void>>;
}
