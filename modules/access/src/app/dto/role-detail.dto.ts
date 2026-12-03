import type { PlatformPermission } from '@literaclubs/shared';
import type { RoleRefDTO } from '../../role';

/** Who made a change; `null` is the system, and a `null` name is a person the directory no longer knows. */
export type ActorDTO = { id: string; name: string | null } | null;

export type RoleDetailDTO = RoleRefDTO & {
  description: string;
  isSystem: boolean;
  permissions: PlatformPermission[];
  /** Permissions that cannot be taken out of the role. */
  lockedPermissions: PlatformPermission[];
  /** Permissions that cannot be put into the role. */
  unavailablePermissions: PlatformPermission[];
  assignable: boolean;
  version: number;
  peopleCount: number;
  updatedAt: string;
  updatedBy: ActorDTO;
};
