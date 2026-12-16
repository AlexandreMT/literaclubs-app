import { Result } from '@literaclubs/shared';
import type { PrivateFileStorageProvider } from '../../../../media-asset';

export class InMemoryPrivateFileStorageProvider implements PrivateFileStorageProvider {
  readonly files = new Map<string, { bytes: Uint8Array; contentType: string }>();
  readonly deleted: string[] = [];
  readonly signRequests: { key: string; expiresInSeconds: number; fileName: string }[] = [];

  async put(key: string, bytes: Uint8Array, contentType: string): Promise<Result<void>> {
    this.files.set(key, { bytes, contentType });
    return Result.ok();
  }

  async delete(key: string): Promise<Result<void>> {
    this.files.delete(key);
    this.deleted.push(key);
    return Result.ok();
  }

  async signedDownloadUrl(
    key: string,
    options: { expiresInSeconds: number; fileName: string },
  ): Promise<Result<string>> {
    this.signRequests.push({ key, ...options });
    return Result.ok(`https://private.test/${key}?signed`);
  }
}
