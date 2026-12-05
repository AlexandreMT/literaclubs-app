import { Result } from '@literaclubs/shared';
import type { SecureTokenProvider } from '../../../../email-change';

export class FakeSecureToken implements SecureTokenProvider {
  private counter = 0;

  async generate(): Promise<Result<{ token: string; hash: string }>> {
    this.counter += 1;
    const token = `token-${this.counter}`;
    return Result.ok({ token, hash: `hash:${token}` });
  }

  async hash(token: string): Promise<Result<string>> {
    return Result.ok(`hash:${token}`);
  }
}
