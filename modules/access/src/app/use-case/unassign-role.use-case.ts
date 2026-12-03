import {
  Id,
  opensPanel,
  Result,
  type PlatformPermission,
  type TransactionContext,
  type TransactionManager,
  type UseCase,
} from '@literaclubs/shared';
import { AccessChange, type AccessChangeRepository } from '../../access-change';
import { AccessErrors } from '../../access.errors';
import type { AccountRoleRepository } from '../../account-role';
import { RolePolicy, type Role, type RoleRepository } from '../../role';
import {
  AssignmentChangeEffect,
  RoleChangeEffect,
  RoleChangeLog,
  RoleChangePolicy,
  type AssignmentChangeOutcome,
  type RoleWorld,
} from '../service';

export interface UnassignRoleInput {
  accountId: string;
  roleRef: string;
  actorId: string;
  confirmed?: unknown;
  reason?: unknown;
  now: Date;
}

export type UnassignRoleOutput = { accountId: string; lostPermissions: PlatformPermission[]; opensPanel: boolean };

const ROLES_MANAGE: PlatformPermission = 'roles.manage';

/** A role locked to `roles.manage` (Super admin): its last holder never leaves, and nobody drops their own. */
const isLockedRole = (role: Role): boolean => RolePolicy.lockedPermissions(role.key).includes(ROLES_MANAGE);

/** The value inside a Result, or a throw that rolls the transaction back (and that Result.tryAsync turns back). */
const unwrap = <T>(result: Result<T>): T => {
  result.validator.throwsIfFailed();
  return result.instance;
};

/** Takes a role from a person, never the last holder of a locked role nor one's own. */
export class UnassignRole implements UseCase<UnassignRoleInput, UnassignRoleOutput> {
  constructor(
    private readonly roles: RoleRepository,
    private readonly assignments: AccountRoleRepository,
    private readonly changes: AccessChangeRepository,
    private readonly transactions: TransactionManager,
  ) {}

  async execute(input: UnassignRoleInput): Promise<Result<UnassignRoleOutput>> {
    const role = await this.loadRole(input.roleRef);
    if (role.isFailure) return Result.fail(role.errors!);
    const assignable = this.ensureAssignable(role.instance);
    if (assignable.isFailure) return Result.fail(assignable.errors!);
    const accountId = this.accountIdOf(input.accountId);
    if (accountId.isFailure) return Result.fail(accountId.errors!);
    const notOwn = this.ensureNotOwnLockedRole(role.instance, accountId.instance, input.actorId);
    if (notOwn.isFailure) return Result.fail(notOwn.errors!);

    return Result.tryAsync(() =>
      this.transactions.runInTransaction((tx) => this.unassignUnderLock(role.instance, accountId.instance, input, tx)),
    );
  }

  private async loadRole(ref: string): Promise<Result<Role>> {
    return RoleChangePolicy.found(await this.roles.findByRef(ref));
  }

  /** The role nobody is given is also never taken. */
  private ensureAssignable(role: Role): Result<void> {
    return RolePolicy.isAssignable(role.key) ? Result.ok() : Result.fail(AccessErrors.USER_ROLE_LOCKED);
  }

  /** The id as stored (lowercase); a value that is no id holds no role. */
  private accountIdOf(accountId: string): Result<string> {
    // Id.tryCreate makes up a new id for an empty value, so that one is refused before it.
    const id = typeof accountId === 'string' && accountId.trim() !== '' ? Id.tryCreate(accountId) : null;
    return id?.isOk ? Result.ok(id.instance.value) : Result.fail(AccessErrors.ASSIGNMENT_NOT_FOUND);
  }

  private ensureNotOwnLockedRole(role: Role, accountId: string, actorId: string): Result<void> {
    const own = actorId.toLowerCase() === accountId;
    return isLockedRole(role) && own ? Result.fail(AccessErrors.CANNOT_REMOVE_OWN_SUPER_ADMIN) : Result.ok();
  }

  /**
   * Runs under the role's row lock, so two removals of the same role count its holders one after the other: of two
   * Super admins removing each other, the second finds the last one. The order (lock, read, check, write) is what
   * makes that hold. Any failure throws, so nothing written here outlives it.
   */
  private async unassignUnderLock(
    role: Role,
    accountId: string,
    input: UnassignRoleInput,
    tx: TransactionContext,
  ): Promise<UnassignRoleOutput> {
    unwrap(await this.assignments.lockRole(role.id, tx));
    const world = unwrap(await this.loadWorld(tx));
    unwrap(this.ensureHeld(world, role, accountId));
    unwrap(this.ensureNotLastHolder(world, role));
    const outcome = AssignmentChangeEffect.unassigning(world, accountId, role);
    unwrap(RoleChangePolicy.ensureConfirmed(outcome.confirmation, input.confirmed));
    const change = unwrap(AccessChange.record(RoleChangeLog.unassigned(role, accountId, input)));

    unwrap(await this.assignments.delete(accountId, role.id, tx));
    unwrap(await this.changes.append(change, tx));
    return this.toOutput(accountId, outcome);
  }

  /** Holders first, read inside the lock; then the roles, to know what each one gives. */
  private async loadWorld(tx: TransactionContext): Promise<Result<RoleWorld>> {
    const assignments = await this.assignments.findAll(tx);
    return RoleChangeEffect.worldOf(await this.roles.findActive(tx), assignments);
  }

  private ensureHeld(world: RoleWorld, role: Role, accountId: string): Result<void> {
    const held = world.assignments.some(
      (assignment) => assignment.accountId === accountId && assignment.roleId === role.id,
    );
    return held ? Result.ok() : Result.fail(AccessErrors.ASSIGNMENT_NOT_FOUND);
  }

  private ensureNotLastHolder(world: RoleWorld, role: Role): Result<void> {
    if (!isLockedRole(role)) return Result.ok();
    const holders = new Set(
      world.assignments.filter((assignment) => assignment.roleId === role.id).map((entry) => entry.accountId),
    );
    return holders.size > 1 ? Result.ok() : Result.fail(AccessErrors.LAST_SUPER_ADMIN);
  }

  private toOutput(accountId: string, outcome: AssignmentChangeOutcome): UnassignRoleOutput {
    return { accountId, lostPermissions: outcome.effect.losses, opensPanel: opensPanel(outcome.effect.after) };
  }
}
