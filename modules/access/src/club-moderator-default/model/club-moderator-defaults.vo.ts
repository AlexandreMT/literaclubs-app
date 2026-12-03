import {
  CLUB_PERMISSIONS,
  isClubPermission,
  permissionDefinitionOf,
  Result,
  type ClubPermission,
} from '@literaclubs/shared';
import { AccessErrors } from '../../access.errors';

const DELEGABLE: readonly ClubPermission[] = CLUB_PERMISSIONS.filter(
  (permission) => permissionDefinitionOf(permission).category === 'delegable',
);

const OWNER_ONLY: readonly ClubPermission[] = CLUB_PERMISSIONS.filter(
  (permission) => permissionDefinitionOf(permission).category === 'owner_only',
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Which delegable club permissions a club moderator has by default, one boolean for each. */
export class ClubModeratorDefaults {
  private constructor(private readonly flags: Readonly<Record<string, boolean>>) {}

  static fromCatalog(): ClubModeratorDefaults {
    const flags: Record<string, boolean> = {};
    for (const permission of DELEGABLE)
      flags[permission] = permissionDefinitionOf(permission).moderatorDefault === true;
    return new ClubModeratorDefaults(flags);
  }

  static tryCreate(enabled: Record<string, unknown>): Result<ClubModeratorDefaults> {
    if (!isRecord(enabled)) return Result.fail(AccessErrors.CLUB_MODERATOR_DEFAULT_INVALID);
    const unknown = Object.keys(enabled).filter((key) => !isClubPermission(key));
    if (unknown.length > 0) return Result.fail(AccessErrors.PERMISSION_UNKNOWN);
    const notDelegable = Object.keys(enabled).filter((key) => !DELEGABLE.some((permission) => permission === key));
    if (notDelegable.length > 0) return Result.fail(AccessErrors.PERMISSION_NOT_DELEGABLE);

    const flags: Record<string, boolean> = {};
    for (const permission of DELEGABLE) {
      const value = enabled[permission];
      if (typeof value !== 'boolean') return Result.fail(AccessErrors.CLUB_MODERATOR_DEFAULT_INVALID);
      flags[permission] = value;
    }
    return Result.ok(new ClubModeratorDefaults(flags));
  }

  /** The club permissions only the owner has, which never become a moderator default; in catalog order. */
  static ownerOnly(): ClubPermission[] {
    return [...OWNER_ONLY];
  }

  /** Merges a partial change over the current values. */
  with(changes: unknown): Result<ClubModeratorDefaults> {
    if (!isRecord(changes)) return Result.fail(AccessErrors.CLUB_MODERATOR_DEFAULT_INVALID);
    return ClubModeratorDefaults.tryCreate({ ...this.flags, ...changes });
  }

  enabled(): ClubPermission[] {
    return DELEGABLE.filter((permission) => this.flags[permission] === true);
  }

  entries(): { permission: ClubPermission; enabled: boolean }[] {
    return DELEGABLE.map((permission) => ({ permission, enabled: this.flags[permission] === true }));
  }
}
