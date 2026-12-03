import { Id, Result, type TransactionContext } from '@literaclubs/shared';
import { AccessErrors } from '../../../../access.errors';
import { Role, type RoleRepository } from '../../../../role';
import type { Snapshottable } from './in-memory-transaction.manager';

const isUuid = (value: string): boolean => Id.tryCreate(value).isOk;

export class InMemoryRoleRepository implements RoleRepository, Snapshottable {
  readonly items = new Map<string, Role>();
  private readonly bumpRefs = new Set<string>();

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
    this.applyPendingBump(role);
    const stored = this.items.get(role.id);
    if (!stored || stored.version !== expectedVersion) return Result.fail(AccessErrors.ROLE_VERSION_CONFLICT);
    this.items.set(role.id, role);
    return Result.ok();
  }

  /** Test helper: someone else saves the role right before the next update of it reaches the store. */
  bumpOnNextUpdate(ref: string): void {
    this.bumpRefs.add(ref);
  }

  /** Test helper: the active role with this key. */
  byKey(key: string): Role {
    const found = this.active().find((role) => role.key === key);
    if (!found) throw new Error(`No active role with key ${key}`);
    return found;
  }

  active(): Role[] {
    return [...this.items.values()].filter((role) => role.deletedAt === null);
  }

  private applyPendingBump(role: Role): void {
    if (!this.bumpRefs.delete(role.ref)) return;
    const stored = this.items.get(role.id);
    if (stored) this.items.set(stored.id, Role.create({ ...stored.props, version: stored.version + 1 }));
  }

  snapshot(): () => void {
    const saved = new Map(this.items);
    return () => {
      this.items.clear();
      saved.forEach((value, key) => this.items.set(key, value));
    };
  }
}
