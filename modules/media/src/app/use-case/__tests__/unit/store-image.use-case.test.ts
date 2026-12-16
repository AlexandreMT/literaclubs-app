import { StoreImage } from '../../store-image.use-case';
import { InMemoryMediaAssetRepository } from '../mock/in-memory-media-asset.repository';
import { InMemoryFileStorageProvider } from '../mock/in-memory-file-storage.provider';
import { FakeImageProcessorProvider } from '../mock/fake-image-processor.provider';

describe('StoreImage', () => {
  const ownerId = '22222222-2222-4222-8222-222222222222';
  let assets: InMemoryMediaAssetRepository;
  let storage: InMemoryFileStorageProvider;
  let processor: FakeImageProcessorProvider;
  let useCase: StoreImage;
  const input = { ownerId, purpose: 'club-cover' as const, bytes: new Uint8Array(1000) };

  beforeEach(() => {
    assets = new InMemoryMediaAssetRepository();
    storage = new InMemoryFileStorageProvider();
    processor = new FakeImageProcessorProvider();
    useCase = new StoreImage(assets, storage, processor);
  });

  test('5 MB plus one byte fails IMAGE_TOO_LARGE before inspecting', async () => {
    const result = await useCase.execute({ ...input, bytes: new Uint8Array(5 * 1024 * 1024 + 1) });
    expect(result.errors).toEqual(['IMAGE_TOO_LARGE']);
    expect(processor.inspectCalls).toBe(0);
  });

  test('bytes that are not an image fail IMAGE_INVALID_TYPE', async () => {
    processor.info = null;
    expect((await useCase.execute(input)).errors).toEqual(['IMAGE_INVALID_TYPE']);
  });

  test.each(['webp', 'gif'])('format %s fails IMAGE_INVALID_TYPE', async (format) => {
    processor.info = { format, width: 2000, height: 1000 };
    expect((await useCase.execute(input)).errors).toEqual(['IMAGE_INVALID_TYPE']);
  });

  test.each([
    [1200, 1600],
    [1000, 1000],
  ])('%ix%i fails IMAGE_NOT_LANDSCAPE', async (width, height) => {
    processor.info = { format: 'jpeg', width, height };
    const result = await useCase.execute(input);
    expect(result.errors).toEqual(['IMAGE_NOT_LANDSCAPE']);
    expect(processor.toWebpCalls).toHaveLength(0);
  });

  test('a file that passes inspection but cannot be converted (corrupt, truncated) fails IMAGE_INVALID_TYPE', async () => {
    processor.toWebpError = 'Input buffer has corrupt header';
    const result = await useCase.execute(input);
    expect(result.errors).toEqual(['IMAGE_INVALID_TYPE']);
    expect(storage.files.size).toBe(0);
    expect(assets.items.size).toBe(0);
  });

  test('a landscape PNG is converted, stored, recorded and returned', async () => {
    const result = await useCase.execute(input);

    expect(result.isFailure).toBe(false);
    expect(processor.toWebpCalls).toEqual([{ maxWidth: 1600, quality: 82 }]);
    const { mediaId, url, width, height } = result.instance;
    const key = `club-covers/${mediaId}.webp`;
    expect(storage.files.get(key)?.contentType).toBe('image/webp');
    expect(url).toBe(storage.publicUrl(key));
    expect([width, height]).toEqual([1600, 800]);
    const asset = assets.items.get(mediaId)!;
    expect(asset).toMatchObject({
      ownerId,
      storageKey: key,
      status: 'ready',
      access: 'public',
      byteSize: 500,
      width: 1600,
      height: 800,
    });
    expect(asset.mimeType).toBe('image/webp');
  });

  test('when the record cannot be created the stored file is deleted and the error returned', async () => {
    assets.failCreateWith = 'DATABASE_DOWN';
    const result = await useCase.execute(input);
    expect(result.errors).toEqual(['DATABASE_DOWN']);
    expect(storage.files.size).toBe(0);
    expect(storage.deleted).toHaveLength(1);
  });
});
