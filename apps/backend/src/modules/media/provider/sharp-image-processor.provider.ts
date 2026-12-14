import { Injectable } from '@nestjs/common';
import type {
  ImageInfo,
  ImageProcessorProvider,
  ProcessedImage,
} from '@literaclubs/media';
import { Result } from '@literaclubs/shared';
import sharp from 'sharp';

// EXIF orientations 5 to 8 turn the picture by a quarter, so the displayed width is the stored height.
const FIRST_QUARTER_TURN_ORIENTATION = 5;

@Injectable()
export class SharpImageProcessor implements ImageProcessorProvider {
  async inspect(bytes: Uint8Array): Promise<Result<ImageInfo | null>> {
    return Result.tryAsync<ImageInfo | null>(async () => {
      try {
        const { format, width, height, orientation } =
          await sharp(bytes).metadata();
        if (format === undefined || width === undefined || height === undefined)
          return null;
        const turned = (orientation ?? 1) >= FIRST_QUARTER_TURN_ORIENTATION;
        return {
          format,
          width: turned ? height : width,
          height: turned ? width : height,
        };
      } catch {
        // sharp rejects bytes it cannot read as an image: that is data, not a failure.
        return null;
      }
    });
  }

  async toWebp(
    bytes: Uint8Array,
    options: { maxWidth: number; quality: number },
  ): Promise<Result<ProcessedImage>> {
    return Result.tryAsync(async () => {
      const { data, info } = await sharp(bytes)
        .rotate()
        .resize({ width: options.maxWidth, withoutEnlargement: true })
        .webp({ quality: options.quality })
        .toBuffer({ resolveWithObject: true });
      return { bytes: data, width: info.width, height: info.height };
    });
  }
}
