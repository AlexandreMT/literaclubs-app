import { Injectable } from '@nestjs/common';
import { PasswordCryptoProvider } from '@literaclubs/account';
import { Result } from '@literaclubs/shared';
import { compare, hash } from 'bcrypt';

export const BCRYPT_COST = 10;

@Injectable()
export class BcryptPasswordCrypto implements PasswordCryptoProvider {
  async hash(plain: string): Promise<Result<string>> {
    return Result.tryAsync(() => hash(plain, BCRYPT_COST));
  }

  async compare(plain: string, hashed: string): Promise<Result<boolean>> {
    return Result.tryAsync(() => compare(plain, hashed));
  }
}
