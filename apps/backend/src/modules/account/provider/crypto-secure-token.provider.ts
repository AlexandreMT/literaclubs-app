import { Injectable } from '@nestjs/common';
import { SecureTokenProvider } from '@literaclubs/account';
import { Result } from '@literaclubs/shared';
import { createHash, randomBytes } from 'node:crypto';

const TOKEN_BYTES = 32;

function sha256Hex(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class CryptoSecureToken implements SecureTokenProvider {
  async generate(): Promise<Result<{ token: string; hash: string }>> {
    return Result.tryAsync(async () => {
      const token = randomBytes(TOKEN_BYTES).toString('base64url');
      return { token, hash: sha256Hex(token) };
    });
  }

  async hash(token: string): Promise<Result<string>> {
    return Result.tryAsync(async () => sha256Hex(token));
  }
}
