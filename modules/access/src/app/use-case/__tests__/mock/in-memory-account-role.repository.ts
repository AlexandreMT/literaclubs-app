import { Result, type TransactionContext } from '@literaclubs/shared';
import type { AccountRole, AccountRoleRepository } from '../../../../account-role';
import type { InMemoryRoleRepository } from './in-memory-role.repository';
import type { Snapshottable } from './in-memory-transaction.manager';

export class InMemoryAccountRoleRepository implements AccountRoleRepository, Snapshottable {
  readonly items = new Map<string, AccountRole>();
  readonly lockedRoleIds: string[] = [];
  private pendingInterleave: (() => Promise<unknown>) | null = null;

  constructor(private readonly roles: InMemoryRoleRepository) {}

  async create(assignment: AccountRole, _tx?: TransactionContext): Promise<Result<void>> {
    const duplicate = [...this.items.values()].some(
      (stored) => stored.accountId === assignment.accountId && stored.roleId === assignment.roleId,
    );
    // Mirrors the unique constraint the database will enforce.
    if (duplicate) return Result.fail('UNIQUE_VIOLATION: account_role(account_id, role_id)');
    this.items.set(assignment.id, assignment);
    return Result.ok();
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
    return Result.ok([...this.items.values()].filter((assignment) => activeRoleIds.has(assignment.roleId)));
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
