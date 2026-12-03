import type { ClubPermission, PlatformPermission, Result } from '@literaclubs/shared';

export interface AccessQuery {
  /** Union of the active roles' permissions, in catalog order. */
  platformPermissionsOf(accountId: string): Promise<Result<PlatformPermission[]>>;
  /** The delegable club permissions enabled by default. */
  clubModeratorDefaults(): Promise<Result<ClubPermission[]>>;
}
