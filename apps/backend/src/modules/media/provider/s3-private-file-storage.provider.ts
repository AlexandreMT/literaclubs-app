import { Inject, Injectable } from '@nestjs/common';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { PrivateFileStorageProvider } from '@literaclubs/media';
import { Result } from '@literaclubs/shared';
import { STORAGE_CONFIG, type StorageConfig } from './storage.config';

/** ASCII-only fallback of a file name: no accents, quotes, backslashes, slashes or control/non-ASCII characters. */
function asciiFileName(fileName: string): string {
  const fallback = fileName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/["\\/]/g, '')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return fallback === '' ? 'download' : fallback;
}

/** `Content-Disposition` value: sanitized ASCII `filename` plus the original name in RFC 5987 `filename*`. */
function attachmentDisposition(fileName: string): string {
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${asciiFileName(fileName)}"; filename*=UTF-8''${encoded}`;
}

/** Private S3-compatible bucket: no anonymous access, files are read only through short-lived signed URLs. */
@Injectable()
export class S3PrivateFileStorage implements PrivateFileStorageProvider {
  private readonly client: S3Client;

  constructor(@Inject(STORAGE_CONFIG) private readonly config: StorageConfig) {
    this.client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      forcePathStyle: config.forcePathStyle,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async put(
    key: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.config.privateBucket,
          Key: key,
          Body: bytes,
          ContentType: contentType,
          CacheControl: 'private, no-store',
        }),
      );
    });
  }

  async delete(key: string): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.config.privateBucket,
          Key: key,
        }),
      );
    });
  }

  async signedDownloadUrl(
    key: string,
    options: { expiresInSeconds: number; fileName: string },
  ): Promise<Result<string>> {
    return Result.tryAsync(() =>
      getSignedUrl(
        this.client,
        new GetObjectCommand({
          Bucket: this.config.privateBucket,
          Key: key,
          ResponseContentDisposition: attachmentDisposition(options.fileName),
        }),
        { expiresIn: options.expiresInSeconds },
      ),
    );
  }
}
