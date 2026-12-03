import { isGuardedPermission, sortByCatalog, type PlatformPermission } from '@literaclubs/shared';

export type RoleGrant = { roleId: string; permissions: readonly PlatformPermission[] };
export type Assignment = { accountId: string; roleId: string };
export type AccessScenario = { roles: readonly RoleGrant[]; assignments: readonly Assignment[] };
export type AccountEffect = {
  accountId: string;
  before: PlatformPermission[];
  after: PlatformPermission[];
  gains: PlatformPermission[];
  losses: PlatformPermission[];
};
export type ConfirmationNeed = { required: boolean; gained: PlatformPermission[]; lost: PlatformPermission[] };
export type RoleChange = { added: readonly PlatformPermission[]; removed: readonly PlatformPermission[] };

export class AccessEffectCalculator {
  static permissionsOf(scenario: AccessScenario, accountId: string): PlatformPermission[] {
    const roleIds = new Set(
      scenario.assignments
        .filter((assignment) => assignment.accountId === accountId)
        .map((assignment) => assignment.roleId),
    );
    const held = scenario.roles.filter((role) => roleIds.has(role.roleId)).flatMap((role) => role.permissions);
    return sortByCatalog(held);
  }

  static compare(before: AccessScenario, after: AccessScenario): AccountEffect[] {
    const accountIds = new Set([...before.assignments, ...after.assignments].map((assignment) => assignment.accountId));
    return [...accountIds].sort().map((accountId) => {
      const permissionsBefore = AccessEffectCalculator.permissionsOf(before, accountId);
      const permissionsAfter = AccessEffectCalculator.permissionsOf(after, accountId);
      return {
        accountId,
        before: permissionsBefore,
        after: permissionsAfter,
        gains: permissionsAfter.filter((permission) => !permissionsBefore.includes(permission)),
        losses: permissionsBefore.filter((permission) => !permissionsAfter.includes(permission)),
      };
    });
  }

  static holdersOf(scenario: AccessScenario, permission: PlatformPermission): number {
    const accountIds = new Set(scenario.assignments.map((assignment) => assignment.accountId));
    return [...accountIds].filter((accountId) =>
      AccessEffectCalculator.permissionsOf(scenario, accountId).includes(permission),
    ).length;
  }

  static confirmationFor(effects: readonly AccountEffect[], roleChange?: RoleChange): ConfirmationNeed {
    const gained = sortByCatalog(
      [...effects.flatMap((effect) => effect.gains), ...(roleChange?.added ?? [])].filter(isGuardedPermission),
    );
    const lost = sortByCatalog(
      [...effects.flatMap((effect) => effect.losses), ...(roleChange?.removed ?? [])].filter(isGuardedPermission),
    );
    return { required: gained.length > 0 || lost.length > 0, gained, lost };
  }
}
