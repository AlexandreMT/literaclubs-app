import { Result, type TransactionManager, type UseCase } from '@literaclubs/shared';
import { AccessChange, type AccessChangeRepository } from '../../access-change';
import type { AccountRoleRepository } from '../../account-role';
import type { Role, RoleRefDTO, RoleRepository } from '../../role';
import type { RoleDraftInput } from '../dto';
import { RoleChangeEffect, RoleChangeLog, RoleChangePolicy, type RoleChangeOutcome, type RoleWorld } from '../service';

export interface ReviseRoleInput {
  roleRef: string;
  actorId: string;
  expectedVersion: unknown;
  draft: RoleDraftInput;
  confirmed?: unknown;
  reason?: unknown;
  now: Date;
}

export type ReviseRoleOutput = { role: RoleRefDTO; version: number; peopleChanging: number };

/** Applies a draft to a role, on the version the person read, and logs it. */
export class ReviseRole implements UseCase<ReviseRoleInput, ReviseRoleOutput> {
  constructor(
    private readonly roles: RoleRepository,
    private readonly assignments: AccountRoleRepository,
    private readonly changes: AccessChangeRepository,
    private readonly transactions: TransactionManager,
  ) {}

  async execute(input: ReviseRoleInput): Promise<Result<ReviseRoleOutput>> {
    const role = await this.loadRole(input.roleRef);
    if (role.isFailure) return Result.fail(role.errors!);
    const version = RoleChangePolicy.ensureVersion(role.instance, input.expectedVersion);
    if (version.isFailure) return Result.fail(version.errors!);
    const next = role.instance.revise(input.draft, input.actorId, input.now);
    if (next.isFailure) return Result.fail(next.errors!);

    const world = await this.loadWorld();
    if (world.isFailure) return Result.fail(world.errors!);
    const outcome = RoleChangeEffect.measure(world.instance, role.instance, next.instance);
    const confirmed = RoleChangePolicy.ensureConfirmed(outcome.confirmation, input.confirmed);
    if (confirmed.isFailure) return Result.fail(confirmed.errors!);
    const change = AccessChange.record(RoleChangeLog.updated(role.instance, next.instance, input));
    if (change.isFailure) return Result.fail(change.errors!);

    const persisted = await this.persist(next.instance, version.instance, change.instance);
    if (persisted.isFailure) return Result.fail(persisted.errors!);
    return this.toOutput(next.instance, outcome);
  }

  private async loadRole(ref: string): Promise<Result<Role>> {
    return RoleChangePolicy.found(await this.roles.findByRef(ref));
  }

  private async loadWorld(): Promise<Result<RoleWorld>> {
    return RoleChangeEffect.worldOf(await this.roles.findActive(), await this.assignments.findAll());
  }

  // Every check ran above; a failure in here (a version moved meanwhile) throws so the transaction rolls back.
  private persist(role: Role, expectedVersion: number, change: AccessChange): Promise<Result<void>> {
    return Result.tryAsync(() =>
      this.transactions.runInTransaction(async (tx) => {
        (await this.roles.update(role, expectedVersion, tx)).validator.throwsIfFailed();
        (await this.changes.append(change, tx)).validator.throwsIfFailed();
      }),
    );
  }

  private toOutput(role: Role, outcome: RoleChangeOutcome): Result<ReviseRoleOutput> {
    return Result.ok({ role: role.toRef(), version: role.version, peopleChanging: outcome.peopleChanging });
  }
}
