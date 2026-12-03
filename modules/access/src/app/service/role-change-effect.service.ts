import type { AccountSummaryDTO } from '@literaclubs/auth';
import { opensPanel, Result, sortByCatalog, type PlatformPermission } from '@literaclubs/shared';
import { SYSTEM_ROLE_KEYS, type Role, type RoleRefDTO } from '../../role';
import type { PermissionCountDTO, PersonEffectDTO, RoleChangePreviewDTO } from '../dto';
import {
  AccessEffectCalculator,
  type AccessScenario,
  type AccountEffect,
  type Assignment,
  type ConfirmationNeed,
} from './access-effect.service';

/** The active roles and who holds each one, as the repositories return them. */
export type RoleWorld = { roles: readonly Role[]; assignments: readonly Assignment[] };

export type RoleChangeOutcome = {
  added: PlatformPermission[];
  removed: PlatformPermission[];
  /** One entry per holder of the role, gains and losses counted across all of their roles. */
  effects: AccountEffect[];
  peopleChanging: number;
  confirmation: ConfirmationNeed;
  before: AccessScenario;
  after: AccessScenario;
};

const changes = (effect: Pick<AccountEffect, 'gains' | 'losses'>): boolean =>
  effect.gains.length > 0 || effect.losses.length > 0;

/**
 * The effect of a role change on the people who hold it. Preview, apply and delete all measure through here,
 * so what the preview shows is what the apply checks.
 */
export class RoleChangeEffect {
  static worldOf(roles: Result<Role[]>, assignments: Result<Assignment[]>): Result<RoleWorld> {
    const loaded = Result.combine([roles, assignments]);
    if (loaded.isFailure) return Result.fail(loaded.errors!);
    const [activeRoles, held] = loaded.instance;
    return Result.ok({ roles: activeRoles, assignments: held });
  }

  /** Storing `next` over `role`; a `null` next deletes the role and takes it from everyone who has it. */
  static measure(world: RoleWorld, role: Role, next: Role | null): RoleChangeOutcome {
    const nextPermissions = next?.permissions ?? [];
    const added = sortByCatalog(nextPermissions.filter((key) => !role.permissions.includes(key)));
    const removed = sortByCatalog(role.permissions.filter((key) => !nextPermissions.includes(key)));
    const before = RoleChangeEffect.scenarioOf(world.roles, world.assignments);
    const after = next
      ? RoleChangeEffect.scenarioOf(
          world.roles.map((entry) => (entry.id === role.id ? next : entry)),
          world.assignments,
        )
      : RoleChangeEffect.scenarioOf(
          world.roles.filter((entry) => entry.id !== role.id),
          world.assignments.filter((assignment) => assignment.roleId !== role.id),
        );
    const holders = new Set(RoleChangeEffect.holdersOf(world, role));
    const effects = AccessEffectCalculator.compare(before, after).filter((effect) => holders.has(effect.accountId));
    // Editing a role asks for confirmation for its own guarded keys too, even with nobody holding it (Decision 4).
    const confirmation = next
      ? AccessEffectCalculator.confirmationFor(effects, { added, removed })
      : AccessEffectCalculator.confirmationFor(effects);
    return { added, removed, effects, peopleChanging: effects.filter(changes).length, confirmation, before, after };
  }

  static preview(
    world: RoleWorld,
    role: Role,
    outcome: RoleChangeOutcome,
    accounts: readonly AccountSummaryDTO[],
  ): RoleChangePreviewDTO {
    return {
      role: role.toRef(),
      version: role.version,
      added: outcome.added,
      removed: outcome.removed,
      permissionCounts: [
        ...outcome.added.map((key) => RoleChangeEffect.countOf(world, outcome, key, 'added')),
        ...outcome.removed.map((key) => RoleChangeEffect.countOf(world, outcome, key, 'removed')),
      ],
      people: RoleChangeEffect.peopleOf(world, role, outcome, accounts),
      peopleTotal: outcome.effects.length,
      peopleChanging: outcome.peopleChanging,
      confirmation: outcome.confirmation,
    };
  }

  private static holdersOf(world: RoleWorld, role: Role): string[] {
    return [
      ...new Set(
        world.assignments.filter((assignment) => assignment.roleId === role.id).map((entry) => entry.accountId),
      ),
    ];
  }

  private static scenarioOf(roles: readonly Role[], assignments: readonly Assignment[]): AccessScenario {
    return {
      roles: roles.map((role) => ({ roleId: role.id, permissions: role.permissions })),
      assignments: assignments.map(({ accountId, roleId }) => ({ accountId, roleId })),
    };
  }

  private static countOf(
    world: RoleWorld,
    outcome: RoleChangeOutcome,
    permission: PlatformPermission,
    change: PermissionCountDTO['change'],
  ): PermissionCountDTO {
    return {
      permission,
      change,
      grantedBy: RoleChangeEffect.refsOf(world.roles.filter((role) => role.permissions.includes(permission))),
      holdersBefore: AccessEffectCalculator.holdersOf(outcome.before, permission),
      holdersAfter: AccessEffectCalculator.holdersOf(outcome.after, permission),
    };
  }

  private static peopleOf(
    world: RoleWorld,
    role: Role,
    outcome: RoleChangeOutcome,
    accounts: readonly AccountSummaryDTO[],
  ): PersonEffectDTO[] {
    const byId = new Map(accounts.map((account) => [account.id, account]));
    const moved = [...outcome.added, ...outcome.removed];
    return outcome.effects
      .flatMap((effect) => {
        const account = byId.get(effect.accountId);
        if (!account) return [];
        const otherRoleIds = new Set(
          world.assignments
            .filter((assignment) => assignment.accountId === effect.accountId && assignment.roleId !== role.id)
            .map((assignment) => assignment.roleId),
        );
        const coveredBy = world.roles.filter(
          (other) => otherRoleIds.has(other.id) && other.permissions.some((key) => moved.includes(key)),
        );
        return [
          {
            account,
            gains: effect.gains,
            losses: effect.losses,
            coveredBy: RoleChangeEffect.refsOf(coveredBy),
            opensPanelBefore: opensPanel(effect.before),
            opensPanelAfter: opensPanel(effect.after),
          },
        ];
      })
      .sort(
        (left, right) =>
          Number(changes(right)) - Number(changes(left)) ||
          left.account.name.localeCompare(right.account.name, 'pt-BR'),
      );
  }

  /** Screen order: system roles in their fixed order, then team roles by name. */
  private static refsOf(roles: readonly Role[]): RoleRefDTO[] {
    const rank = (role: Role): number => (role.key ? SYSTEM_ROLE_KEYS.indexOf(role.key) : SYSTEM_ROLE_KEYS.length);
    return [...roles]
      .sort((left, right) => rank(left) - rank(right) || left.name.localeCompare(right.name, 'pt-BR'))
      .map((role) => role.toRef());
  }
}
