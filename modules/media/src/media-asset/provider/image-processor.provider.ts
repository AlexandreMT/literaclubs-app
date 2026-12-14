import type { Result } from '@literaclubs/shared';

/** `width` and `height` are the dimensions after EXIF orientation is applied. */
export type ImageInfo = { format: string; width: number; height: number };

export type ProcessedImage = { bytes: Uint8Array; width: number; height: number };

export interface ImageProcessorProvider {
  /** Reads the format and size from the bytes; `null` data means the bytes are not an image. */
  inspect(bytes: Uint8Array): Promise<Result<ImageInfo | null>>;
  /** Auto-rotates by EXIF, shrinks to `maxWidth` when wider, and encodes as WebP. */
  toWebp(bytes: Uint8Array, options: { maxWidth: number; quality: number }): Promise<Result<ProcessedImage>>;
}
