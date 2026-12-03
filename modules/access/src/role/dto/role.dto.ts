import type { PlatformPermission } from '@literaclubs/shared';
import type { SystemRoleKey } from '../model';

export type RoleRefDTO = { ref: string; id: string; key: SystemRoleKey | null; name: string };

export type RoleRecordDTO = {
  id: string;
  key: SystemRoleKey | null;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: PlatformPermission[];
  version: number;
  assignedCount: number;
  updatedAt: string;
  updatedById: string | null;
};
