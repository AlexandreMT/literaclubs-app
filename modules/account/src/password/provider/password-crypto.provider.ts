import { Result } from '@literaclubs/shared';

export interface PasswordCryptoProvider {
  hash(plain: string): Promise<Result<string>>;
  compare(plain: string, hash: string): Promise<Result<boolean>>;
}
