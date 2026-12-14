import type { Result } from '@literaclubs/shared';

export interface FileStorageProvider {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<Result<void>>;
  /** Deleting a key that does not exist succeeds. */
  delete(key: string): Promise<Result<void>>;
  /** Builds the public address from configuration; no I/O, so it is the one method that is not async. */
  publicUrl(key: string): string;
}
