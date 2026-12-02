import { CreateRepository, Result } from '@literaclubs/shared';
import { Password } from '../model/password.entity';

export interface PasswordRepository extends CreateRepository<Password> {
  // The current password is the one with the latest createdAt.
  findCurrentByUserId(userId: string): Promise<Result<Password | null>>;
}
