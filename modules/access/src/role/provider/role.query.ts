import type { Result } from '@literaclubs/shared';
import type { RoleRecordDTO } from '../dto';

export interface RoleQuery {
  list(): Promise<Result<RoleRecordDTO[]>>;
  /** Named apart from RoleRepository.findByRef so one class can implement both. */
  findRecordByRef(ref: string): Promise<Result<RoleRecordDTO | null>>;
}
