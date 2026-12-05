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

/** Why a holder cannot lose a role: an `AccessErrors` code. */
export type RoleRemovalLock = typeof AccessErrors.CANNOT_REMOVE_OWN_SUPER_ADMIN | typeof AccessErrors.LAST_SUPER_ADMIN;

export interface RoleRemoval {
  key: SystemRoleKey | null;
  /** The holder's id as stored (lowercase). */
  holderId: string;
  actorId: string;
  /** How many people hold the role; left out, only the own-role rule is checked. */
  holderCount?: number;
}

export class RolePolicy {
  /** Permissions that cannot be taken out of the role. */
  static lockedPermissions(key: SystemRoleKey | null): PlatformPermission[] {
    return key === 'super_admin' ? [ROLES_MANAGE] : [];
  }

  /** A role with a locked permission: its last holder is never removed, and nobody removes their own. */
  static isLocked(key: SystemRoleKey | null): boolean {
    return RolePolicy.lockedPermissions(key).length > 0;
  }

  /**
   * Why the holder cannot lose the role, or null when they can: a locked role keeps its last holder (checked first, so
   * the last holder reads why even on their own row), and nobody removes their own locked role. The one rule the team list (its locks) and the removal itself both follow.
   */
  static removalLockOf(removal: RoleRemoval): RoleRemovalLock | null {
    if (!RolePolicy.isLocked(removal.key)) return null;
    if (removal.holderCount !== undefined && removal.holderCount <= 1) return AccessErrors.LAST_SUPER_ADMIN;
    if (removal.holderId === removal.actorId.toLowerCase()) return AccessErrors.CANNOT_REMOVE_OWN_SUPER_ADMIN;
    return null;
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
