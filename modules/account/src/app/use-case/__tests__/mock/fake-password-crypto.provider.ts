import { Result } from '@literaclubs/shared';
import type { PasswordCryptoProvider } from '../../../../password';

// Deterministic, bcrypt-shaped hash (passes HashPassword): '$2b$10$' + 53 characters.
export class FakePasswordCrypto implements PasswordCryptoProvider {
  hashCalls = 0;
  compareCalls = 0;
  failOnHash?: string;

  async hash(plain: string): Promise<Result<string>> {
    this.hashCalls += 1;
    if (this.failOnHash) return Result.fail(this.failOnHash);
    return Result.ok(this.digest(plain));
  }

  async compare(plain: string, hash: string): Promise<Result<boolean>> {
    this.compareCalls += 1;
    return Result.ok(this.digest(plain) === hash);
  }

  private digest(plain: string): string {
    const body = Buffer.from(plain)
      .toString('base64url')
      .replace(/-/g, '.')
      .replace(/_/g, '/')
      .slice(0, 53)
      .padEnd(53, 'a');
    return `$2b$10$${body}`;
  }
}
