import {
  Result,
  type PlatformPermission,
  type TransactionContext,
  type TransactionManager,
  type UseCase,
} from '@literaclubs/shared';
import { AccessChange, type AccessChangeRepository } from '../../access-change';
import type { AccountRoleRepository } from '../../account-role';
import type { Role, RoleRepository } from '../../role';
import { RoleChangeEffect, RoleChangeLog, RoleChangePolicy, type RoleChangeOutcome, type RoleWorld } from '../service';

/** The value inside a Result, or a throw that rolls the transaction back (and that Result.tryAsync turns back). */
const unwrap = <T>(result: Result<T>): T => {
  result.validator.throwsIfFailed();
  return result.instance;
};

export interface DeleteRoleInput {
  roleRef: string;
  actorId: string;
  confirmed?: unknown;
  reason?: unknown;
  now: Date;
}

export type DeleteRoleOutput = { affected: { accountId: string; losses: PlatformPermission[] }[] };

/** Soft-deletes a team role and takes it from everyone who has it. */
export class DeleteRole implements UseCase<DeleteRoleInput, DeleteRoleOutput> {
  constructor(
    private readonly roles: RoleRepository,
    private readonly assignments: AccountRoleRepository,
    private readonly changes: AccessChangeRepository,
    private readonly transactions: TransactionManager,
  ) {}

  async execute(input: DeleteRoleInput): Promise<Result<DeleteRoleOutput>> {
    const role = await this.loadRole(input.roleRef);
    if (role.isFailure) return Result.fail(role.errors!);
    const deleted = role.instance.softDelete(input.actorId, input.now);
    if (deleted.isFailure) return Result.fail(deleted.errors!);

    return Result.tryAsync(() =>
      this.transactions.runInTransaction((tx) => this.deleteUnderLock(role.instance, deleted.instance, input, tx)),
    );
  }

  private async loadRole(ref: string): Promise<Result<Role>> {
    return RoleChangePolicy.found(await this.roles.findByRef(ref));
  }

  /**
   * Runs under the role's row lock, which also holds back an assignment of the role until the commit, so the holders
   * read here are the ones the delete removes: each is in the confirmation, the log and the answer. Every check runs
   * before the first write, and any failure throws, so nothing written here outlives it.
   */
  private async deleteUnderLock(
    role: Role,
    deleted: Role,
    input: DeleteRoleInput,
    tx: TransactionContext,
  ): Promise<Result<DeleteRoleOutput>> {
    unwrap(await this.assignments.lockRole(role.id, tx));
    const world = unwrap(await this.loadWorld(tx));
    const outcome = RoleChangeEffect.measure(world, role, null);
    unwrap(RoleChangePolicy.ensureConfirmed(outcome.confirmation, input.confirmed));
    const holders = outcome.effects.map((effect) => effect.accountId);
    const change = unwrap(AccessChange.record(RoleChangeLog.deleted(role, holders, input)));

    // A version moved meanwhile fails the first write, before anything else is written.
    unwrap(await this.roles.update(deleted, role.version, tx));
    unwrap(await this.assignments.deleteByRole(deleted.id, tx));
    unwrap(await this.changes.append(change, tx));
    return this.toOutput(outcome);
  }

  /** Holders first, read inside the lock; then the roles, to know what each one gives. */
  private async loadWorld(tx: TransactionContext): Promise<Result<RoleWorld>> {
    const assignments = await this.assignments.findAll(tx);
    return RoleChangeEffect.worldOf(await this.roles.findActive(tx), assignments);
  }

  private toOutput(outcome: RoleChangeOutcome): Result<DeleteRoleOutput> {
    return Result.ok({ affected: outcome.effects.map(({ accountId, losses }) => ({ accountId, losses })) });
  }
}
