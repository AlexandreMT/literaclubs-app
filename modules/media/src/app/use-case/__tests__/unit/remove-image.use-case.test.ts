import { MediaAccess, MediaAsset, MediaAssetStatus } from '../../../../media-asset';
import { RemoveImage } from '../../remove-image.use-case';
import { InMemoryMediaAssetRepository } from '../mock/in-memory-media-asset.repository';
import { InMemoryFileStorageProvider } from '../mock/in-memory-file-storage.provider';

describe('RemoveImage', () => {
  const ownerId = '22222222-2222-4222-8222-222222222222';
  const otherId = '33333333-3333-4333-8333-333333333333';
  const mediaId = '44444444-4444-4444-8444-444444444444';
  const now = new Date('2026-03-01T12:00:00Z');
  let assets: InMemoryMediaAssetRepository;
  let storage: InMemoryFileStorageProvider;
  let useCase: RemoveImage;

  const readyAsset = () =>
    MediaAsset.create({
      id: mediaId,
      ownerId,
      storageKey: `club-covers/${mediaId}.webp`,
      mimeType: 'image/webp',
      byteSize: 10,
      width: 20,
      height: 10,
      access: MediaAccess.Public,
      status: MediaAssetStatus.Ready,
      removedAt: null,
    });

  beforeEach(() => {
    assets = new InMemoryMediaAssetRepository();
    storage = new InMemoryFileStorageProvider();
    useCase = new RemoveImage(assets, storage, () => now);
  });

  test('an unknown id fails MEDIA_NOT_FOUND', async () => {
    expect((await useCase.execute({ mediaId, ownerId })).errors).toEqual(['MEDIA_NOT_FOUND']);
  });

  test("another owner's asset fails MEDIA_NOT_FOUND and stays untouched", async () => {
    assets.items.set(mediaId, readyAsset());
    expect((await useCase.execute({ mediaId, ownerId: otherId })).errors).toEqual(['MEDIA_NOT_FOUND']);
    expect(assets.items.get(mediaId)!.status).toBe('ready');
    expect(storage.deleted).toEqual([]);
  });

  test('a private document fails MEDIA_NOT_FOUND and its file is never deleted', async () => {
    const key = `club-reading-materials/${mediaId}.pdf`;
    assets.items.set(
      mediaId,
      MediaAsset.create({
        id: mediaId,
        ownerId,
        storageKey: key,
        mimeType: 'application/pdf',
        byteSize: 10,
        width: null,
        height: null,
        access: MediaAccess.Private,
        status: MediaAssetStatus.Ready,
        removedAt: null,
      }),
    );
    expect((await useCase.execute({ mediaId, ownerId })).errors).toEqual(['MEDIA_NOT_FOUND']);
    expect(assets.items.get(mediaId)!.status).toBe('ready');
    expect(storage.deleted).toEqual([]);
  });

  test('the owner removes a ready asset and its file is deleted', async () => {
    assets.items.set(mediaId, readyAsset());
    const result = await useCase.execute({ mediaId, ownerId });
    expect(result.isFailure).toBe(false);
    expect(assets.items.get(mediaId)).toMatchObject({ status: 'removed', removedAt: now });
    expect(storage.deleted).toEqual([`club-covers/${mediaId}.webp`]);
  });

  test('an already removed asset succeeds without touching storage', async () => {
    assets.items.set(mediaId, readyAsset().remove(new Date('2026-01-01T00:00:00Z')).instance);
    const result = await useCase.execute({ mediaId, ownerId });
    expect(result.isFailure).toBe(false);
    expect(storage.deleted).toEqual([]);
  });
});
