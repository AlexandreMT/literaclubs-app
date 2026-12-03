import {
  CLUB_PERMISSIONS,
  PERMISSION_CATALOG,
  PLATFORM_PERMISSIONS,
  type ClubPermission,
  type Permission,
  type PermissionDefinition,
  type PlatformPermission,
} from './permission.constant';

export function isPlatformPermission(value: unknown): value is PlatformPermission {
  return PLATFORM_PERMISSIONS.some((key) => key === value);
}

export function isClubPermission(value: unknown): value is ClubPermission {
  return CLUB_PERMISSIONS.some((key) => key === value);
}

export function permissionDefinitionOf(key: Permission): PermissionDefinition {
  const definition = PERMISSION_CATALOG.find((entry) => entry.key === key);
  if (!definition) throw new Error(`Permission ${key} is not in the catalog`);
  return definition;
}

export function isGuardedPermission(key: Permission): boolean {
  return permissionDefinitionOf(key).flag !== null;
}

export function opensPanel(platform: readonly PlatformPermission[]): boolean {
  return platform.length > 0;
}

export function sortByCatalog<P extends Permission>(keys: Iterable<P>): P[] {
  const wanted = new Set<Permission>(keys);
  return PERMISSION_CATALOG.map((entry) => entry.key).filter((key): key is P => wanted.has(key));
}
