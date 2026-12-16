import { MediaAccess, MediaAsset, MediaAssetStatus } from '../../../../media-asset';
import { GetDocumentDownloadUrl } from '../../get-document-download-url.use-case';
import { InMemoryMediaAssetRepository } from '../mock/in-memory-media-asset.repository';
import { InMemoryPrivateFileStorageProvider } from '../mock/in-memory-private-file-storage.provider';

describe('GetDocumentDownloadUrl', () => {
  const mediaId = '44444444-4444-4444-8444-444444444444';
  const key = `club-reading-materials/${mediaId}.pdf`;
  let assets: InMemoryMediaAssetRepository;
  let storage: InMemoryPrivateFileStorageProvider;
  let useCase: GetDocumentDownloadUrl;

  const asset = (access: MediaAccess, status = MediaAssetStatus.Ready) =>
    MediaAsset.create({
      id: mediaId,
      ownerId: '22222222-2222-4222-8222-222222222222',
      storageKey: key,
      mimeType: 'application/pdf',
      byteSize: 10,
      width: null,
      height: null,
      access,
      status,
      removedAt: status === MediaAssetStatus.Removed ? new Date('2026-01-01T00:00:00Z') : null,
    });

  beforeEach(() => {
    assets = new InMemoryMediaAssetRepository();
    storage = new InMemoryPrivateFileStorageProvider();
    useCase = new GetDocumentDownloadUrl(assets, storage);
  });

  test('an unknown id fails MEDIA_NOT_FOUND', async () => {
    expect((await useCase.execute({ mediaId, baseName: 'x' })).errors).toEqual(['MEDIA_NOT_FOUND']);
  });

  test('a public asset fails MEDIA_NOT_FOUND', async () => {
    assets.items.set(mediaId, asset(MediaAccess.Public));
    expect((await useCase.execute({ mediaId, baseName: 'x' })).errors).toEqual(['MEDIA_NOT_FOUND']);
    expect(storage.signRequests).toEqual([]);
  });

  test('a removed asset fails MEDIA_NOT_FOUND', async () => {
    assets.items.set(mediaId, asset(MediaAccess.Private, MediaAssetStatus.Removed));
    expect((await useCase.execute({ mediaId, baseName: 'x' })).errors).toEqual(['MEDIA_NOT_FOUND']);
    expect(storage.signRequests).toEqual([]);
  });

  test('a ready PDF is signed for 300 seconds with the base name plus the stored extension', async () => {
    assets.items.set(mediaId, asset(MediaAccess.Private));
    const result = await useCase.execute({ mediaId, baseName: 'Guia de leitura' });
    expect(result.instance).toBe(`https://private.test/${key}?signed`);
    expect(storage.signRequests).toEqual([{ key, expiresInSeconds: 300, fileName: 'Guia de leitura.pdf' }]);
  });
});
