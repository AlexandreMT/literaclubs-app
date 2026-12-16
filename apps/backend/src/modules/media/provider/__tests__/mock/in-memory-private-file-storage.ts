import { Result } from '@literaclubs/shared';
import type { PrivateFileStorageProvider } from '@literaclubs/media';

/** Test double for the private storage: keeps the bytes in memory and builds `http://private.test/<key>?name=<name>` URLs. */
export class InMemoryPrivateFileStorage implements PrivateFileStorageProvider {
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

  signedDownloadUrl(
    key: string,
    options: { expiresInSeconds: number; fileName: string },
  ): Promise<Result<string>> {
    return Promise.resolve(
      Result.ok(
        `http://private.test/${key}?name=${encodeURIComponent(options.fileName)}`,
      ),
    );
  }
}
