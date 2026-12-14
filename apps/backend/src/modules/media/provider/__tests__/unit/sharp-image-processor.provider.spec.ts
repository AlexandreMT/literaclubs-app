import sharp from 'sharp';
import { SharpImageProcessor } from '../../sharp-image-processor.provider';

const processor = new SharpImageProcessor();

const png = (width: number, height: number): Promise<Buffer> =>
  sharp({ create: { width, height, channels: 3, background: '#336699' } })
    .png()
    .toBuffer();

const orientedJpeg = (): Promise<Buffer> =>
  sharp({
    create: { width: 1600, height: 1200, channels: 3, background: '#aa3333' },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();

const isWebp = (bytes: Uint8Array): boolean => {
  const buffer = Buffer.from(bytes);
  return (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  );
};

describe('SharpImageProcessor', () => {
  describe('inspect', () => {
    it('reads format and size from a PNG', async () => {
      const result = await processor.inspect(await png(2400, 1200));
      expect(result.instance).toEqual({
        format: 'png',
        width: 2400,
        height: 1200,
      });
    });

    it('answers null for random bytes', async () => {
      const result = await processor.inspect(
        Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
      );
      expect(result.isFailure).toBe(false);
      expect(result.instance).toBeNull();
    });

    it('answers null for a text file', async () => {
      const result = await processor.inspect(
        Buffer.from('not an image, just text', 'utf-8'),
      );
      expect(result.isFailure).toBe(false);
      expect(result.instance).toBeNull();
    });

    it('swaps width and height for EXIF orientation 6', async () => {
      const result = await processor.inspect(await orientedJpeg());
      expect(result.instance).toEqual({
        format: 'jpeg',
        width: 1200,
        height: 1600,
      });
    });
  });

  describe('toWebp', () => {
    it('encodes WebP and shrinks to the max width', async () => {
      const result = await processor.toWebp(await png(3200, 1600), {
        maxWidth: 1600,
        quality: 82,
      });
      expect(isWebp(result.instance.bytes)).toBe(true);
      expect(result.instance).toMatchObject({ width: 1600, height: 800 });
    });

    it('returns the rotated dimensions for an oriented JPEG', async () => {
      const result = await processor.toWebp(await orientedJpeg(), {
        maxWidth: 1600,
        quality: 82,
      });
      expect(isWebp(result.instance.bytes)).toBe(true);
      expect(result.instance).toMatchObject({ width: 1200, height: 1600 });
    });

    it('does not enlarge a smaller image', async () => {
      const result = await processor.toWebp(await png(1000, 500), {
        maxWidth: 1600,
        quality: 82,
      });
      expect(result.instance).toMatchObject({ width: 1000, height: 500 });
    });
  });
});
