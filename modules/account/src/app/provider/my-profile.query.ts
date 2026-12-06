import { Result } from '@literaclubs/shared';
import { MyProfileDTO } from '../dto';

// Reads the signed-in user's profile across User, Profile and Password. Answers ok(null) for a missing or soft-deleted account.
export interface MyProfileQuery {
  findById(userId: string): Promise<Result<MyProfileDTO | null>>;
}
