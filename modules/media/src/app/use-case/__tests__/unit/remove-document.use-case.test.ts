import { MediaAccess, MediaAsset, MediaAssetStatus } from '../../../../media-asset';
import { RemoveDocument } from '../../remove-document.use-case';
import { InMemoryMediaAssetRepository } from '../mock/in-memory-media-asset.repository';
import { InMemoryPrivateFileStorageProvider } from '../mock/in-memory-private-file-storage.provider';

describe('RemoveDocument', () => {
  const ownerId = '22222222-2222-4222-8222-222222222222';
  const mediaId = '44444444-4444-4444-8444-444444444444';
  const now = new Date('2026-03-01T12:00:00Z');
  const key = `club-reading-materials/${mediaId}.pdf`;
  let assets: InMemoryMediaAssetRepository;
  let storage: InMemoryPrivateFileStorageProvider;
  let useCase: RemoveDocument;

  const asset = (access: MediaAccess) =>
    MediaAsset.create({
      id: mediaId,
      ownerId,
      storageKey: key,
      mimeType: 'application/pdf',
      byteSize: 10,
      width: null,
      height: null,
      access,
      status: MediaAssetStatus.Ready,
      removedAt: null,
    });

  beforeEach(() => {
    assets = new InMemoryMediaAssetRepository();
    storage = new InMemoryPrivateFileStorageProvider();
    useCase = new RemoveDocument(assets, storage, () => now);
  });

  test('an unknown id fails MEDIA_NOT_FOUND', async () => {
    expect((await useCase.execute({ mediaId })).errors).toEqual(['MEDIA_NOT_FOUND']);
  });

  test('a public asset fails MEDIA_NOT_FOUND and stays untouched', async () => {
    assets.items.set(mediaId, asset(MediaAccess.Public));
    expect((await useCase.execute({ mediaId })).errors).toEqual(['MEDIA_NOT_FOUND']);
    expect(assets.items.get(mediaId)!.status).toBe('ready');
    expect(storage.deleted).toEqual([]);
  });

  test('a ready private asset is marked removed and its file deleted', async () => {
    assets.items.set(mediaId, asset(MediaAccess.Private));
    const result = await useCase.execute({ mediaId });
    expect(result.isFailure).toBe(false);
    expect(assets.items.get(mediaId)).toMatchObject({ status: 'removed', removedAt: now });
    expect(storage.deleted).toEqual([key]);
  });

  test('removing again succeeds without touching storage', async () => {
    assets.items.set(mediaId, asset(MediaAccess.Private).remove(new Date('2026-01-01T00:00:00Z')).instance);
    const result = await useCase.execute({ mediaId });
    expect(result.isFailure).toBe(false);
    expect(storage.deleted).toEqual([]);
  });
});
