import {
  isClubPermission,
  isPlatformPermission,
  type ClubPermission,
  type PermissionDefinition,
  type PlatformPermission,
} from '@literaclubs/shared';
import { SYSTEM_ROLE_KEYS, type SystemRoleKey } from '../../role/model/system-role.constant';

export type StoredPermission = {
  key: string;
  scope: string;
  area: string;
  flag: string | null;
  category: string | null;
};

export type CatalogSyncState = {
  permissions: readonly StoredPermission[];
  existingSystemRoles: readonly SystemRoleKey[];
};

export type CatalogSyncPlan = {
  /** Keys that left the code. */
  remove: string[];
  /** Keys that are new in the code. */
  insert: PermissionDefinition[];
  /** Keys whose scope, area, flag or category changed. */
  update: PermissionDefinition[];
  /** Missing system roles, in SYSTEM_ROLE_KEYS order. */
  createSystemRoles: SystemRoleKey[];
  /** New platform keys, only when super_admin already exists (a new one starts with the full catalog). */
  grantToSuperAdmin: PlatformPermission[];
  /** Delegable keys that are new or just became delegable. */
  addModeratorDefaults: { permission: ClubPermission; enabled: boolean }[];
  /** Keys that stopped being delegable. */
  removeModeratorDefaults: ClubPermission[];
};

const DELEGABLE = 'delegable';

/** What the boot-time catalog sync must do to bring the database in line with the code. Pure; the backend executes it. */
export class CatalogSyncPlanner {
  static plan(catalog: readonly PermissionDefinition[], state: CatalogSyncState): CatalogSyncPlan {
    const storedByKey = new Map(state.permissions.map((permission) => [permission.key, permission]));
    const catalogKeys = new Set(catalog.map((definition) => definition.key));

    const insert = catalog.filter((definition) => !storedByKey.has(definition.key));
    const update = catalog.filter((definition) => {
      const current = storedByKey.get(definition.key);
      return current !== undefined && CatalogSyncPlanner.differs(current, definition);
    });
    const createSystemRoles = SYSTEM_ROLE_KEYS.filter((key) => !state.existingSystemRoles.includes(key));
    const superAdminExists = state.existingSystemRoles.includes('super_admin');

    return {
      remove: state.permissions.filter((permission) => !catalogKeys.has(permission.key)).map((p) => p.key),
      insert,
      update,
      createSystemRoles,
      grantToSuperAdmin: superAdminExists ? CatalogSyncPlanner.platformKeys(insert) : [],
      addModeratorDefaults: catalog
        .filter((definition) => definition.category === DELEGABLE)
        .filter((definition) => storedByKey.get(definition.key)?.category !== DELEGABLE)
        .flatMap((definition) =>
          isClubPermission(definition.key)
            ? [{ permission: definition.key, enabled: definition.moderatorDefault === true }]
            : [],
        ),
      removeModeratorDefaults: catalog
        .filter((definition) => definition.category !== DELEGABLE)
        .filter((definition) => storedByKey.get(definition.key)?.category === DELEGABLE)
        .map((definition) => definition.key)
        .filter(isClubPermission),
    };
  }

  static isEmpty(plan: CatalogSyncPlan): boolean {
    return (
      plan.remove.length === 0 &&
      plan.insert.length === 0 &&
      plan.update.length === 0 &&
      plan.createSystemRoles.length === 0 &&
      plan.grantToSuperAdmin.length === 0 &&
      plan.addModeratorDefaults.length === 0 &&
      plan.removeModeratorDefaults.length === 0
    );
  }

  private static differs(stored: StoredPermission, definition: PermissionDefinition): boolean {
    return (
      stored.scope !== definition.scope ||
      stored.area !== definition.area ||
      stored.flag !== definition.flag ||
      stored.category !== definition.category
    );
  }

  private static platformKeys(definitions: readonly PermissionDefinition[]): PlatformPermission[] {
    return definitions.flatMap((definition) => (isPlatformPermission(definition.key) ? [definition.key] : []));
  }
}
