import type { Result } from '@literaclubs/shared';

/** Storage whose files are never public: they are read only through short-lived signed URLs. */
export interface PrivateFileStorageProvider {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<Result<void>>;
  /** Deleting a key that does not exist succeeds. */
  delete(key: string): Promise<Result<void>>;
  /** A URL that downloads the file as `fileName` and stops working after `expiresInSeconds`. */
  signedDownloadUrl(key: string, options: { expiresInSeconds: number; fileName: string }): Promise<Result<string>>;
}
