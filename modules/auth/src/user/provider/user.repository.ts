import { CreateRepository, Result, UpdateRepository } from '@literaclubs/shared';
import { User } from '../model/user.entity';

export interface UserRepository extends CreateRepository<User>, UpdateRepository<User> {
  findByEmail(email: string): Promise<Result<User | null>>;
  findById(id: string): Promise<Result<User | null>>;
}
