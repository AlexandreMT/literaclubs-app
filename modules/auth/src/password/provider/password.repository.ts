import { CreateRepository, Result } from '@literaclubs/shared';
import { Password } from '../model/password.entity';

export interface PasswordRepository extends CreateRepository<Password> {
  findById(id: string): Promise<Result<Password | null>>;
}
