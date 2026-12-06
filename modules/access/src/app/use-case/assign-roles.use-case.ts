import type { AccountDirectoryQuery } from '@literaclubs/account';
import {
  Id,
  opensPanel,
  permissionDefinitionOf,
  Result,
  type TransactionManager,
  type UseCase,
} from '@literaclubs/shared';
import { AccessChange, type AccessChangeRepository } from '../../access-change';
import { AccessErrors } from '../../access.errors';
import { AccountRole, type AccountRoleRepository } from '../../account-role';
import { RolePolicy, type Role, type RoleRepository } from '../../role';
import {
  AssignmentChangeEffect,
  RoleChangeEffect,
  RoleChangeLog,
  RoleChangePolicy,
  type AssignmentChangeOutcome,
  type RoleWorld,
} from '../service';

export interface AssignRolesInput {
  accountId: string;
  roleRefs: unknown;
  /** Null when the system assigns (the grant command). */
  actorId: string | null;
  confirmed?: unknown;
  reason?: unknown;
  now: Date;
}

export type AssignRolesOutput = {
  accountId: string;
  permissionCount: number;
  sensitivePermissionCount: number;
  opensPanel: boolean;
};

/** Gives a person one or more roles; the ones they already have are skipped. */
export class AssignRoles implements UseCase<AssignRolesInput, AssignRolesOutput> {
  constructor(
    private readonly roles: RoleRepository,
    private readonly assignments: AccountRoleRepository,
    private readonly changes: AccessChangeRepository,
    private readonly directory: AccountDirectoryQuery,
    private readonly transactions: TransactionManager,
  ) {}

  async execute(input: AssignRolesInput): Promise<Result<AssignRolesOutput>> {
    const refs = this.refsOf(input.roleRefs);
    if (refs.isFailure) return Result.fail(refs.errors!);
    const accountId = await this.loadAccountId(input.accountId);
    if (accountId.isFailure) return Result.fail(accountId.errors!);
    const roles = await this.loadAssignableRoles(refs.instance);
    if (roles.isFailure) return Result.fail(roles.errors!);

    const world = await this.loadWorld();
    if (world.isFailure) return Result.fail(world.errors!);
    const added = this.notHeld(world.instance, accountId.instance, roles.instance);
    const outcome = AssignmentChangeEffect.assigning(world.instance, accountId.instance, added);
    const confirmed = RoleChangePolicy.ensureConfirmed(outcome.confirmation, input.confirmed);
    if (confirmed.isFailure) return Result.fail(confirmed.errors!);
    const writes = this.writesFor(added, accountId.instance, input);
    if (writes.isFailure) return Result.fail(writes.errors!);

    const persisted = await this.persist(writes.instance);
    if (persisted.isFailure) return Result.fail(persisted.errors!);
    return this.toOutput(accountId.instance, outcome);
  }

  /** A non-empty list of strings; anything else (a string, a number in the list, no list) is ROLES_REQUIRED. */
  private refsOf(roleRefs: unknown): Result<string[]> {
    if (!Array.isArray(roleRefs) || roleRefs.length === 0) return Result.fail(AccessErrors.ROLES_REQUIRED);
    if (!roleRefs.every((ref): ref is string => typeof ref === 'string')) {
      return Result.fail(AccessErrors.ROLES_REQUIRED);
    }
    return Result.ok(roleRefs);
  }

  /** The normalized id of an account the directory knows. */
  private async loadAccountId(accountId: string): Promise<Result<string>> {
    // Id.tryCreate makes up a new id for an empty value, so that one is refused before it.
    const id = typeof accountId === 'string' && accountId.trim() !== '' ? Id.tryCreate(accountId) : null;
    if (!id || id.isFailure) return Result.fail(AccessErrors.ACCOUNT_NOT_FOUND);
    const found = await this.directory.findByIds([id.instance.value]);
    if (found.isFailure) return Result.fail(found.errors!);
    return found.instance.length > 0 ? Result.ok(id.instance.value) : Result.fail(AccessErrors.ACCOUNT_NOT_FOUND);
  }

  /** Every ref names an active role that can be assigned; the same role named twice counts once. */
  private async loadAssignableRoles(refs: readonly string[]): Promise<Result<Role[]>> {
    const roles = new Map<string, Role>();
    for (const ref of refs) {
      const role = RoleChangePolicy.found(await this.roles.findByRef(ref));
      if (role.isFailure) return Result.fail(role.errors!);
      if (!RolePolicy.isAssignable(role.instance.key)) return Result.fail(AccessErrors.USER_ROLE_LOCKED);
      roles.set(role.instance.id, role.instance);
    }
    return Result.ok([...roles.values()]);
  }

  private async loadWorld(): Promise<Result<RoleWorld>> {
    return RoleChangeEffect.worldOf(await this.roles.findActive(), await this.assignments.findAll());
  }

  private notHeld(world: RoleWorld, accountId: string, roles: readonly Role[]): Role[] {
    const held = new Set(
      world.assignments.filter((assignment) => assignment.accountId === accountId).map((entry) => entry.roleId),
    );
    return roles.filter((role) => !held.has(role.id));
  }

  /** Builds every row to write, so nothing that can fail is left for after the first write. */
  private writesFor(
    roles: readonly Role[],
    accountId: string,
    input: AssignRolesInput,
  ): Result<{ assignment: AccountRole; change: AccessChange }[]> {
    return Result.combine(
      roles.map((role) => {
        const assignment = AccountRole.tryCreate({
          id: Id.createUUID(),
          accountId,
          roleId: role.id,
          assignedAt: input.now,
          assignedBy: input.actorId,
          createdAt: input.now,
          updatedAt: input.now,
        });
        const change = AccessChange.record(RoleChangeLog.assigned(role, accountId, input));
        const both = Result.combine([assignment, change]);
        if (both.isFailure) return Result.fail<{ assignment: AccountRole; change: AccessChange }>(both.errors!);
        return Result.ok({ assignment: both.instance[0], change: both.instance[1] });
      }),
    );
  }

  // Every check ran above; a failure in here throws so the transaction rolls back. A role someone else gave the person
  // meanwhile is already held: it is skipped, and its log entry is the one that assign wrote.
  private persist(writes: readonly { assignment: AccountRole; change: AccessChange }[]): Promise<Result<void>> {
    return Result.tryAsync(() =>
      this.transactions.runInTransaction(async (tx) => {
        for (const { assignment, change } of writes) {
          const stored = await this.assignments.createUnlessHeld(assignment, tx);
          stored.validator.throwsIfFailed();
          if (stored.instance) (await this.changes.append(change, tx)).validator.throwsIfFailed();
        }
      }),
    );
  }

  private toOutput(accountId: string, outcome: AssignmentChangeOutcome): Result<AssignRolesOutput> {
    const permissions = outcome.effect.after;
    return Result.ok({
      accountId,
      permissionCount: permissions.length,
      sensitivePermissionCount: permissions.filter((key) => permissionDefinitionOf(key).flag === 'sensitive').length,
      opensPanel: opensPanel(permissions),
    });
  }
}
