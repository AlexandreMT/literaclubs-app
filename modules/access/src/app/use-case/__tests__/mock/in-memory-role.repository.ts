import { Id, Result, type TransactionContext } from '@literaclubs/shared';
import { AccessErrors } from '../../../../access.errors';
import { Role, type RoleQuery, type RoleRecordDTO, type RoleRepository } from '../../../../role';
import type { Snapshottable } from './in-memory-transaction.manager';

const isUuid = (value: string): boolean => Id.tryCreate(value).isOk;

export class InMemoryRoleRepository implements RoleRepository, RoleQuery, Snapshottable {
  readonly items = new Map<string, Role>();
  private readonly bumpRefs = new Set<string>();
  private pendingInterleave: (() => Promise<unknown>) | null = null;
  private pendingAfterFindByRef: (() => Promise<unknown>) | null = null;
  private assignedCountOf: (roleId: string) => number = () => 0;

  async create(role: Role, _tx?: TransactionContext): Promise<Result<void>> {
    this.items.set(role.id, role);
    return Result.ok();
  }

  async findByRef(ref: string, _tx?: TransactionContext): Promise<Result<Role | null>> {
    const found = this.active().find((role) => (isUuid(ref) ? role.id === ref.toLowerCase() : role.key === ref));
    const operation = this.pendingAfterFindByRef;
    this.pendingAfterFindByRef = null;
    if (operation) await operation();
    return Result.ok(found ?? null);
  }

  async list(): Promise<Result<RoleRecordDTO[]>> {
    return Result.ok(this.active().map((role) => this.toRecord(role)));
  }

  async findRecordByRef(ref: string): Promise<Result<RoleRecordDTO | null>> {
    const found = await this.findByRef(ref);
    return Result.ok(found.instance ? this.toRecord(found.instance) : null);
  }

  async findActive(_tx?: TransactionContext): Promise<Result<Role[]>> {
    await this.runPendingInterleave();
    return Result.ok(this.active());
  }

  /** Matches the contract: a missing or deleted stored role is ROLE_NOT_FOUND, another version a conflict. */
  async update(role: Role, expectedVersion: number, _tx?: TransactionContext): Promise<Result<void>> {
    this.applyPendingBump(role);
    const stored = this.items.get(role.id);
    if (!stored || stored.deletedAt !== null) return Result.fail(AccessErrors.ROLE_NOT_FOUND);
    if (stored.version !== expectedVersion) return Result.fail(AccessErrors.ROLE_VERSION_CONFLICT);
    this.items.set(role.id, role);
    return Result.ok();
  }

  /** Test helper: someone else saves the role right before the next update of it reaches the store. */
  bumpOnNextUpdate(ref: string): void {
    this.bumpRefs.add(ref);
  }

  /**
   * Test helper: runs another operation to completion at the next findActive, which use cases call after loading
   * the role and before their transaction, so it lands between their read and their write.
   */
  interleaveAtNextFindActive(operation: () => Promise<unknown>): void {
    this.pendingInterleave = operation;
  }

  /**
   * Test helper: runs another operation to completion right after the next findByRef has read, so the caller holds
   * the role as it was before that operation committed (a stale version), and its transaction starts after it.
   */
  interleaveAfterNextFindByRef(operation: () => Promise<unknown>): void {
    this.pendingAfterFindByRef = operation;
  }

  /** Wired by the fake that holds the assignments, so a record carries how many people have the role. */
  countAssignmentsWith(counter: (roleId: string) => number): void {
    this.assignedCountOf = counter;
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

  private toRecord(role: Role): RoleRecordDTO {
    return {
      id: role.id,
      key: role.key,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      permissions: role.permissions,
      version: role.version,
      assignedCount: this.assignedCountOf(role.id),
      updatedAt: role.updatedAt.toISOString(),
      updatedById: role.updatedBy,
    };
  }

  private async runPendingInterleave(): Promise<void> {
    const operation = this.pendingInterleave;
    this.pendingInterleave = null;
    if (operation) await operation();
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
