import type { RoleRefDTO } from '../../role';

export type TeamAssignmentDTO = {
  accountId: string;
  role: RoleRefDTO;
  assignedAt: string;
  assignedById: string | null;
};
