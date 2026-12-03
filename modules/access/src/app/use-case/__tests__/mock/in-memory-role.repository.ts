import { Id, Result, type TransactionContext } from '@literaclubs/shared';
import { AccessErrors } from '../../../../access.errors';
import type { Role, RoleRepository } from '../../../../role';
import type { Snapshottable } from './in-memory-transaction.manager';

const isUuid = (value: string): boolean => Id.tryCreate(value).isOk;

export class InMemoryRoleRepository implements RoleRepository, Snapshottable {
  readonly items = new Map<string, Role>();

  async create(role: Role, _tx?: TransactionContext): Promise<Result<void>> {
    this.items.set(role.id, role);
    return Result.ok();
  }

  async findByRef(ref: string, _tx?: TransactionContext): Promise<Result<Role | null>> {
    const found = this.active().find((role) => (isUuid(ref) ? role.id === ref.toLowerCase() : role.key === ref));
    return Result.ok(found ?? null);
  }

  async findActive(_tx?: TransactionContext): Promise<Result<Role[]>> {
    return Result.ok(this.active());
  }

  /** Checks the version the way the database will; a soft-deleted role is written through as well. */
  async update(role: Role, expectedVersion: number, _tx?: TransactionContext): Promise<Result<void>> {
    const stored = this.items.get(role.id);
    if (!stored || stored.version !== expectedVersion) return Result.fail(AccessErrors.ROLE_VERSION_CONFLICT);
    this.items.set(role.id, role);
    return Result.ok();
  }

  active(): Role[] {
    return [...this.items.values()].filter((role) => role.deletedAt === null);
  }

  snapshot(): () => void {
    const saved = new Map(this.items);
    return () => {
      this.items.clear();
      saved.forEach((value, key) => this.items.set(key, value));
    };
  }
}
