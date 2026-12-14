import { Result } from '@literaclubs/shared';
import type { FileStorageProvider } from '../../../../media-asset';

export class InMemoryFileStorageProvider implements FileStorageProvider {
  readonly files = new Map<string, { bytes: Uint8Array; contentType: string }>();
  readonly deleted: string[] = [];

  async put(key: string, bytes: Uint8Array, contentType: string): Promise<Result<void>> {
    this.files.set(key, { bytes, contentType });
    return Result.ok();
  }

  async delete(key: string): Promise<Result<void>> {
    this.files.delete(key);
    this.deleted.push(key);
    return Result.ok();
  }

  publicUrl(key: string): string {
    return `https://files.test/${key}`;
  }
}
