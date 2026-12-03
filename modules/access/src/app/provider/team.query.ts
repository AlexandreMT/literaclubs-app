import type { Result } from '@literaclubs/shared';
import type { TeamAssignmentDTO } from '../dto';

export interface TeamQuery {
  list(): Promise<Result<TeamAssignmentDTO[]>>;
  rolesOf(accountId: string): Promise<Result<TeamAssignmentDTO[]>>;
}
