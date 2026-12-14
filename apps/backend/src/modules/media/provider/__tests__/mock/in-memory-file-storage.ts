import { Result } from '@literaclubs/shared';
import type { FileStorageProvider } from '@literaclubs/media';

/** Test double for the file storage: keeps the bytes in memory and builds `http://storage.test/<key>` URLs. */
export class InMemoryFileStorage implements FileStorageProvider {
  readonly files = new Map<
    string,
    { bytes: Uint8Array; contentType: string }
  >();

  put(
    key: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<Result<void>> {
    this.files.set(key, { bytes, contentType });
    return Promise.resolve(Result.ok());
  }

  delete(key: string): Promise<Result<void>> {
    this.files.delete(key);
    return Promise.resolve(Result.ok());
  }

  publicUrl(key: string): string {
    return `http://storage.test/${key}`;
  }
}
