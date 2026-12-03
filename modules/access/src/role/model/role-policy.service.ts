import {
  isPlatformPermission,
  PLATFORM_PERMISSIONS,
  Result,
  sortByCatalog,
  type PlatformPermission,
} from '@literaclubs/shared';
import { AccessErrors } from '../../access.errors';
import type { SystemRoleKey } from './system-role.constant';

const ROLES_MANAGE: PlatformPermission = 'roles.manage';

export class RolePolicy {
  /** Permissions that cannot be taken out of the role. */
  static lockedPermissions(key: SystemRoleKey | null): PlatformPermission[] {
    return key === 'super_admin' ? [ROLES_MANAGE] : [];
  }

  /** A role with a locked permission: its last holder is never removed, and nobody removes their own. */
  static isLocked(key: SystemRoleKey | null): boolean {
    return RolePolicy.lockedPermissions(key).length > 0;
  }

  /** Permissions that cannot be put into the role. */
  static unavailablePermissions(key: SystemRoleKey | null): PlatformPermission[] {
    if (key === 'user') return [...PLATFORM_PERMISSIONS];
    if (key === 'super_admin') return [];
    return [ROLES_MANAGE];
  }

  static isAssignable(key: SystemRoleKey | null): boolean {
    return key !== 'user';
  }

  static validatePermissions(key: SystemRoleKey | null, permissions: unknown): Result<PlatformPermission[]> {
    if (!Array.isArray(permissions) || !permissions.every(isPlatformPermission)) {
      return Result.fail(AccessErrors.PERMISSION_UNKNOWN);
    }
    const normalized = sortByCatalog<PlatformPermission>(permissions);
    const missing = RolePolicy.lockedPermissions(key).some((locked) => !normalized.includes(locked));
    if (missing) return Result.fail(AccessErrors.CRITICAL_PERMISSION_LOCKED);
    if (key !== 'super_admin' && normalized.includes(ROLES_MANAGE)) {
      return Result.fail(AccessErrors.CRITICAL_PERMISSION_SUPER_ADMIN_ONLY);
    }
    if (key === 'user' && normalized.length > 0) return Result.fail(AccessErrors.USER_ROLE_LOCKED);
    return Result.ok(normalized);
  }
}
