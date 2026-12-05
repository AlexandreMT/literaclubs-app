import { CreateRepository, Result } from '@literaclubs/shared';
import { User } from '../model/user.entity';

export interface UserRepository extends CreateRepository<User> {
  findByEmail(email: string): Promise<Result<User | null>>;
  findById(id: string): Promise<Result<User | null>>;
}
