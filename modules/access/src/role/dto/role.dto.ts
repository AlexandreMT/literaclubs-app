import type { PlatformPermission } from '@literaclubs/shared';
import type { SystemRoleKey } from '../model/system-role.constant';

export type RoleRefDTO = { ref: string; id: string; key: SystemRoleKey | null; name: string };

export type RoleRecordDTO = {
  id: string;
  key: SystemRoleKey | null;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: PlatformPermission[];
  version: number;
  /** Accounts holding the role (lowercase ids); the account directory says which of them are still active. */
  holderIds: string[];
  updatedAt: string;
  updatedById: string | null;
};
