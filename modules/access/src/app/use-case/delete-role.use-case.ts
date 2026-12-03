import { Result, type PlatformPermission, type TransactionManager, type UseCase } from '@literaclubs/shared';
import { AccessChange, type AccessChangeRepository } from '../../access-change';
import type { AccountRoleRepository } from '../../account-role';
import type { Role, RoleRepository } from '../../role';
import { RoleChangeEffect, RoleChangeLog, RoleChangePolicy, type RoleChangeOutcome, type RoleWorld } from '../service';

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

    const world = await this.loadWorld();
    if (world.isFailure) return Result.fail(world.errors!);
    const outcome = RoleChangeEffect.measure(world.instance, role.instance, null);
    const confirmed = RoleChangePolicy.ensureConfirmed(outcome.confirmation, input.confirmed);
    if (confirmed.isFailure) return Result.fail(confirmed.errors!);
    const holders = outcome.effects.map((effect) => effect.accountId);
    const change = AccessChange.record(RoleChangeLog.deleted(role.instance, holders, input));
    if (change.isFailure) return Result.fail(change.errors!);

    const persisted = await this.persist(deleted.instance, role.instance.version, change.instance);
    if (persisted.isFailure) return Result.fail(persisted.errors!);
    return this.toOutput(outcome);
  }

  private async loadRole(ref: string): Promise<Result<Role>> {
    return RoleChangePolicy.found(await this.roles.findByRef(ref));
  }

  private async loadWorld(): Promise<Result<RoleWorld>> {
    return RoleChangeEffect.worldOf(await this.roles.findActive(), await this.assignments.findAll());
  }

  // Every check ran above; a failure in here (a version moved meanwhile) throws so the transaction rolls back.
  private persist(deleted: Role, expectedVersion: number, change: AccessChange): Promise<Result<void>> {
    return Result.tryAsync(() =>
      this.transactions.runInTransaction(async (tx) => {
        (await this.roles.update(deleted, expectedVersion, tx)).validator.throwsIfFailed();
        (await this.assignments.deleteByRole(deleted.id, tx)).validator.throwsIfFailed();
        (await this.changes.append(change, tx)).validator.throwsIfFailed();
      }),
    );
  }

  private toOutput(outcome: RoleChangeOutcome): Result<DeleteRoleOutput> {
    return Result.ok({ affected: outcome.effects.map(({ accountId, losses }) => ({ accountId, losses })) });
  }
}
