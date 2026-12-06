import type { AccountSummaryDTO } from '@literaclubs/account';
import type { RoleRefDTO, RoleRemovalLock } from '../../role';
import type { ActorDTO } from './role-detail.dto';

export type TeamRoleLock = RoleRemovalLock;

export type TeamMemberDTO = {
  account: AccountSummaryDTO;
  roles: { role: RoleRefDTO; assignedAt: string; assignedBy: ActorDTO; lock: TeamRoleLock | null }[];
};
