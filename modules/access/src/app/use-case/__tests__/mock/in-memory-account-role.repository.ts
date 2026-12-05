import { Result, type TransactionContext } from '@literaclubs/shared';
import type { AccountRole, AccountRoleRepository } from '../../../../account-role';
import type { Role } from '../../../../role';
import type { TeamAssignmentDTO } from '../../../dto';
import type { TeamQuery } from '../../../provider';
import type { InMemoryRoleRepository } from './in-memory-role.repository';
import type { Snapshottable } from './in-memory-transaction.manager';

export class InMemoryAccountRoleRepository implements AccountRoleRepository, TeamQuery, Snapshottable {
  readonly items = new Map<string, AccountRole>();
  readonly lockedRoleIds: string[] = [];
  private pendingInterleave: (() => Promise<unknown>) | null = null;
  private pendingAfterFindAll: (() => Promise<unknown>) | null = null;

  constructor(private readonly roles: InMemoryRoleRepository) {
    roles.readHoldersWith((roleId) =>
      [...this.items.values()].filter((entry) => entry.roleId === roleId).map((entry) => entry.accountId),
    );
  }

  /** The people with a role: only active roles count, as in the real query. */
  async list(): Promise<Result<TeamAssignmentDTO[]>> {
    const roles = new Map(this.roles.active().map((role) => [role.id, role]));
    const toDTO = (assignment: AccountRole, role: Role): TeamAssignmentDTO => ({
      accountId: assignment.accountId,
      role: role.toRef(),
      assignedAt: assignment.assignedAt.toISOString(),
      assignedById: assignment.assignedBy,
    });
    return Result.ok(
      [...this.items.values()].flatMap((assignment) => {
        const role = roles.get(assignment.roleId);
        return role ? [toDTO(assignment, role)] : [];
      }),
    );
  }

  async rolesOf(accountId: string): Promise<Result<TeamAssignmentDTO[]>> {
    const team = await this.list();
    return Result.ok(team.instance.filter((assignment) => assignment.accountId === accountId));
  }

  async createUnlessHeld(assignment: AccountRole, _tx?: TransactionContext): Promise<Result<boolean>> {
    const held = [...this.items.values()].some(
      (stored) => stored.accountId === assignment.accountId && stored.roleId === assignment.roleId,
    );
    // Mirrors the unique constraint on account_role(account_id, role_id), which the adapter skips on conflict.
    if (held) return Result.ok(false);
    this.items.set(assignment.id, assignment);
    return Result.ok(true);
  }

  async delete(accountId: string, roleId: string, _tx?: TransactionContext): Promise<Result<void>> {
    for (const [id, assignment] of this.items) {
      if (assignment.accountId === accountId && assignment.roleId === roleId) this.items.delete(id);
    }
    return Result.ok();
  }

  async deleteByRole(roleId: string, _tx?: TransactionContext): Promise<Result<void>> {
    for (const [id, assignment] of this.items) {
      if (assignment.roleId === roleId) this.items.delete(id);
    }
    return Result.ok();
  }

  async findAll(_tx?: TransactionContext): Promise<Result<AccountRole[]>> {
    const activeRoleIds = new Set(this.roles.active().map((role) => role.id));
    const found = [...this.items.values()].filter((assignment) => activeRoleIds.has(assignment.roleId));
    const operation = this.pendingAfterFindAll;
    this.pendingAfterFindAll = null;
    if (operation) await operation();
    return Result.ok(found);
  }

  async lockRole(roleId: string, _tx: TransactionContext): Promise<Result<void>> {
    this.lockedRoleIds.push(roleId);
    const operation = this.pendingInterleave;
    this.pendingInterleave = null;
    if (operation) await operation();
    return Result.ok();
  }

  /**
   * Test helper: runs another operation to completion inside the next lockRole, as a transaction that held the row
   * lock first and committed before this one got it. The fake transaction still restores its own snapshot on a
   * rollback, so assert on the returned results, not on the stored state, after such a run.
   */
  interleaveAtNextLockRole(operation: () => Promise<unknown>): void {
    this.pendingInterleave = operation;
  }

  /**
   * Test helper: runs another operation to completion right after the next findAll has read, so that read is stale:
   * the operation committed between the caller's read and its writes.
   */
  interleaveAfterNextFindAll(operation: () => Promise<unknown>): void {
    this.pendingAfterFindAll = operation;
  }

  /** Test helper: the assignments of one account. */
  of(accountId: string): AccountRole[] {
    return [...this.items.values()].filter((assignment) => assignment.accountId === accountId);
  }

  snapshot(): () => void {
    const saved = new Map(this.items);
    return () => {
      this.items.clear();
      saved.forEach((value, key) => this.items.set(key, value));
    };
  }
}
