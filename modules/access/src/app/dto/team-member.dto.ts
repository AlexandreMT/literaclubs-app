import type { AccountSummaryDTO } from '@literaclubs/auth';
import type { RoleRefDTO } from '../../role';
import type { AccessErrors } from '../../access.errors';
import type { ActorDTO } from './role-detail.dto';

export type TeamRoleLock = typeof AccessErrors.CANNOT_REMOVE_OWN_SUPER_ADMIN | typeof AccessErrors.LAST_SUPER_ADMIN;

export type TeamMemberDTO = {
  account: AccountSummaryDTO;
  roles: { role: RoleRefDTO; assignedAt: string; assignedBy: ActorDTO; lock: TeamRoleLock | null }[];
};
