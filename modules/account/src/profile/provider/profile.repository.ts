import { CreateRepository, Result, UpdateRepository } from '@literaclubs/shared';
import { Profile } from '../model';

// findById answers Result.ok(null) when the record does not exist.
export interface ProfileRepository extends CreateRepository<Profile>, UpdateRepository<Profile> {
  findById(id: string): Promise<Result<Profile | null>>;
}
