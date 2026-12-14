import { Result } from '@literaclubs/shared';
import type { ImageInfo, ImageProcessorProvider, ProcessedImage } from '../../../../media-asset';

export class FakeImageProcessorProvider implements ImageProcessorProvider {
  info: ImageInfo | null = { format: 'png', width: 2400, height: 1200 };
  processed: ProcessedImage = { bytes: new Uint8Array(500), width: 1600, height: 800 };
  /** When set, `toWebp` fails with it, as sharp does on a corrupt or truncated file that passed `inspect`. */
  toWebpError: string | null = null;
  inspectCalls = 0;
  toWebpCalls: { maxWidth: number; quality: number }[] = [];

  async inspect(_bytes: Uint8Array): Promise<Result<ImageInfo | null>> {
    this.inspectCalls += 1;
    return Result.ok(this.info);
  }

  async toWebp(_bytes: Uint8Array, options: { maxWidth: number; quality: number }): Promise<Result<ProcessedImage>> {
    this.toWebpCalls.push(options);
    return this.toWebpError === null ? Result.ok(this.processed) : Result.fail(this.toWebpError);
  }
}
