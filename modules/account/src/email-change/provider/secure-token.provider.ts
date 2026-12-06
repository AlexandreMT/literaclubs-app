import { Result } from '@literaclubs/shared';

export interface SecureTokenProvider {
  // A new random token and its hash; only the hash is stored.
  generate(): Promise<Result<{ token: string; hash: string }>>;
  hash(token: string): Promise<Result<string>>;
}
