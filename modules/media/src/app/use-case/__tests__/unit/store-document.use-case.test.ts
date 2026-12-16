import { StoreDocument } from '../../store-document.use-case';
import { InMemoryMediaAssetRepository } from '../mock/in-memory-media-asset.repository';
import { InMemoryPrivateFileStorageProvider } from '../mock/in-memory-private-file-storage.provider';

describe('StoreDocument', () => {
  const ownerId = '22222222-2222-4222-8222-222222222222';
  let assets: InMemoryMediaAssetRepository;
  let storage: InMemoryPrivateFileStorageProvider;
  let useCase: StoreDocument;
  const pdf = new Uint8Array([...new TextEncoder().encode('%PDF-1.7'), 1, 2, 3]);
  const input = { ownerId, purpose: 'club-reading-material' as const, bytes: pdf };

  beforeEach(() => {
    assets = new InMemoryMediaAssetRepository();
    storage = new InMemoryPrivateFileStorageProvider();
    useCase = new StoreDocument(assets, storage);
  });

  test('10 MB plus one byte fails DOCUMENT_TOO_LARGE before anything is stored', async () => {
    const result = await useCase.execute({ ...input, bytes: new Uint8Array(10 * 1024 * 1024 + 1) });
    expect(result.errors).toEqual(['DOCUMENT_TOO_LARGE']);
    expect(storage.files.size).toBe(0);
    expect(assets.items.size).toBe(0);
  });

  test.each([
    ['empty bytes', new Uint8Array(0)],
    ['a GIF', new TextEncoder().encode('GIF89a....')],
  ])('%s fails DOCUMENT_INVALID_TYPE', async (_name, bytes) => {
    const result = await useCase.execute({ ...input, bytes });
    expect(result.errors).toEqual(['DOCUMENT_INVALID_TYPE']);
    expect(storage.files.size).toBe(0);
  });

  test('a PDF is stored privately under its key and recorded', async () => {
    const result = await useCase.execute(input);

    expect(result.isFailure).toBe(false);
    const { mediaId, mimeType, byteSize } = result.instance;
    const key = `club-reading-materials/${mediaId}.pdf`;
    expect(mimeType).toBe('application/pdf');
    expect(byteSize).toBe(pdf.length);
    expect(storage.files.get(key)).toEqual({ bytes: pdf, contentType: 'application/pdf' });
    expect(assets.items.get(mediaId)).toMatchObject({
      ownerId,
      storageKey: key,
      mimeType: 'application/pdf',
      access: 'private',
      width: null,
      height: null,
      byteSize: pdf.length,
      status: 'ready',
    });
  });

  test('when the record cannot be created the stored file is deleted and the error returned', async () => {
    assets.failCreateWith = 'DATABASE_DOWN';
    const result = await useCase.execute(input);
    expect(result.errors).toEqual(['DATABASE_DOWN']);
    expect(storage.files.size).toBe(0);
    expect(storage.deleted).toHaveLength(1);
  });
});
