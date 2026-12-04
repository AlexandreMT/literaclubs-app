import type { RoleDetailDTO } from '@literaclubs/access';
import {
  isGuardedPermission,
  isPlatformPermission,
  opensPanel,
  permissionDefinitionOf,
  PLATFORM_PERMISSIONS,
  sortByCatalog,
  type PlatformPermission,
} from '@literaclubs/shared';

// The effect of giving or taking roles, computed in the browser from the roles already loaded, so the
// dialogs can say it before the person confirms. The API recomputes it and applies the locks.

/** Every permission the roles give together, once, in catalog order; a key this build does not know is left out. */
export function permissionsOfRoles(roles: readonly RoleDetailDTO[]): PlatformPermission[] {
  return sortByCatalog(roles.flatMap((role) => role.permissions).filter(isPlatformPermission));
}

/** A role with every platform permission ("Todas as permissões, inclusive esta área"). */
export function hasEveryPermission(role: RoleDetailDTO): boolean {
  const permissions = new Set(permissionsOfRoles([role]));
  return PLATFORM_PERMISSIONS.every((permission) => permissions.has(permission));
}

/** How many of the permissions give access to personal data. */
export function sensitiveCountOf(permissions: readonly PlatformPermission[]): number {
  return permissions.filter((permission) => permissionDefinitionOf(permission).flag === 'sensitive').length;
}

export type AssignmentEffect = {
  /** What the person holds after the assignment, counting the roles they already have. */
  permissionCount: number;
  sensitiveCount: number;
  /** Sensitive or critical permissions the person does not have yet: they ask for the confirmation. */
  newGuarded: PlatformPermission[];
  opensPanelBefore: boolean;
  opensPanelAfter: boolean;
};

export function assignmentEffect(
  current: readonly RoleDetailDTO[],
  chosen: readonly RoleDetailDTO[],
): AssignmentEffect {
  const before = permissionsOfRoles(current);
  const after = permissionsOfRoles([...current, ...chosen]);
  const held = new Set(before);
  return {
    permissionCount: after.length,
    sensitiveCount: sensitiveCountOf(after),
    newGuarded: after.filter((permission) => !held.has(permission) && isGuardedPermission(permission)),
    opensPanelBefore: opensPanel(before),
    opensPanelAfter: opensPanel(after),
  };
}

export type RemovalEffect = {
  /** Permissions of the removed role that no other role of the person gives. */
  lost: PlatformPermission[];
  opensPanelAfter: boolean;
};

export function removalEffect(current: readonly RoleDetailDTO[], removing: RoleDetailDTO): RemovalEffect {
  const after = permissionsOfRoles(current.filter((role) => role.id !== removing.id));
  const kept = new Set(after);
  return {
    lost: permissionsOfRoles([removing]).filter((permission) => !kept.has(permission)),
    opensPanelAfter: opensPanel(after),
  };
}

/** The details of the roles a person holds, from the roles already loaded (matched by id). */
export function rolesByIds(roles: readonly RoleDetailDTO[], held: readonly { id: string }[]): RoleDetailDTO[] {
  const ids = new Set(held.map((role) => role.id));
  return roles.filter((role) => ids.has(role.id));
}

/** The first name, for the effect sentences ("Paulo passa a abrir o painel…"). */
export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}
