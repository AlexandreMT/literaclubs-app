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

/**
 * The most pixels a picture may declare before sharp refuses to decode it (a 5 MB file can declare a canvas of
 * billions): 40 million covers any camera photo, well above the 1600 px wide cover it becomes.
 */
export const SHARP_LIMIT_INPUT_PIXELS = 40_000_000;
const SHARP_INPUT_OPTIONS = { limitInputPixels: SHARP_LIMIT_INPUT_PIXELS };

@Injectable()
export class SharpImageProcessor implements ImageProcessorProvider {
  async inspect(bytes: Uint8Array): Promise<Result<ImageInfo | null>> {
    return Result.tryAsync<ImageInfo | null>(async () => {
      try {
        const { format, width, height, orientation } = await sharp(
          bytes,
          SHARP_INPUT_OPTIONS,
        ).metadata();
        if (format === undefined || width === undefined || height === undefined)
          return null;
        // Reading the header decodes nothing, so the limit is checked here too: an oversized canvas is not an image.
        if (width * height > SHARP_LIMIT_INPUT_PIXELS) return null;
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
      const { data, info } = await sharp(bytes, SHARP_INPUT_OPTIONS)
        .rotate()
        .resize({ width: options.maxWidth, withoutEnlargement: true })
        .webp({ quality: options.quality })
        .toBuffer({ resolveWithObject: true });
      return { bytes: data, width: info.width, height: info.height };
    });
  }
}
