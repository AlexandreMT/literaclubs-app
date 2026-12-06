import type { AccountSummaryDTO } from '@literaclubs/account';
import type { PlatformPermission } from '@literaclubs/shared';
import type { RoleRefDTO } from '../../role';
import type { ConfirmationNeed } from '../service/access-effect.service';

export type PermissionCountDTO = {
  permission: PlatformPermission;
  change: 'added' | 'removed';
  /** The roles that grant the permission today, in screen order. */
  grantedBy: RoleRefDTO[];
  holdersBefore: number;
  holdersAfter: number;
};

export type PersonEffectDTO = {
  account: AccountSummaryDTO;
  gains: PlatformPermission[];
  losses: PlatformPermission[];
  /** The person's other roles that grant any of the keys entering or leaving the role. */
  coveredBy: RoleRefDTO[];
  opensPanelBefore: boolean;
  opensPanelAfter: boolean;
};

export type RoleChangePreviewDTO = {
  role: RoleRefDTO;
  /** The stored version the preview was measured against. */
  version: number;
  added: PlatformPermission[];
  removed: PlatformPermission[];
  permissionCounts: PermissionCountDTO[];
  /** Holders of the role: who changes first, then by name. */
  people: PersonEffectDTO[];
  peopleTotal: number;
  peopleChanging: number;
  confirmation: ConfirmationNeed;
};
