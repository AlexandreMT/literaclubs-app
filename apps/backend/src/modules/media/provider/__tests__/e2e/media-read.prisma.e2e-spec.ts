import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { MediaAccess, MediaAsset, MediaAssetStatus } from '@literaclubs/media';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { MediaAssetPrisma } from '../../media-asset.prisma';
import { DocumentInfoPrisma, ImageUrlsPrisma } from '../../media-read.prisma';
import { S3FileStorage } from '../../s3-file-storage.provider';
import { S3PrivateFileStorage } from '../../s3-private-file-storage.provider';
import { InMemoryFileStorage } from '../mock/in-memory-file-storage';
import { InMemoryPrivateFileStorage } from '../mock/in-memory-private-file-storage';

// Needs Postgres with the migrations applied. The suite deletes only the rows it created.
describe('media read queries (e2e)', () => {
  let prisma: PrismaService;
  let assets: MediaAssetPrisma;
  let urls: ImageUrlsPrisma;
  let documents: DocumentInfoPrisma;
  let close: () => Promise<void>;
  const ids: string[] = [];

  const newAsset = (access: MediaAccess): MediaAsset => {
    const id = randomUUID();
    ids.push(id);
    const isPrivate = access === MediaAccess.Private;
    return MediaAsset.create({
      id,
      ownerId: randomUUID(),
      storageKey: isPrivate
        ? `club-reading-materials/${id}.pdf`
        : `club-covers/${id}.webp`,
      mimeType: isPrivate ? 'application/pdf' : 'image/webp',
      byteSize: 4321,
      width: isPrivate ? null : 1600,
      height: isPrivate ? null : 800,
      access,
      status: MediaAssetStatus.Ready,
      removedAt: null,
    });
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(S3FileStorage)
      .useValue(new InMemoryFileStorage())
      .overrideProvider(S3PrivateFileStorage)
      .useValue(new InMemoryPrivateFileStorage())
      .compile();
    prisma = moduleRef.get(PrismaService);
    assets = moduleRef.get(MediaAssetPrisma);
    urls = moduleRef.get(ImageUrlsPrisma);
    documents = moduleRef.get(DocumentInfoPrisma);
    close = () => moduleRef.close();
  });

  afterAll(async () => {
    await prisma.client.mediaAsset.deleteMany({ where: { id: { in: ids } } });
    await close();
  });

  it('leaves a private asset out of the public image URLs', async () => {
    const image = newAsset(MediaAccess.Public);
    const document = newAsset(MediaAccess.Private);
    await assets.create(image);
    await assets.create(document);

    const result = await urls.execute([image.id, document.id]);
    expect(result.instance).toEqual([
      { mediaId: image.id, url: `http://storage.test/${image.storageKey}` },
    ]);
  });

  it('returns type and size of a ready private asset only', async () => {
    const ready = newAsset(MediaAccess.Private);
    const removed = newAsset(MediaAccess.Private);
    const image = newAsset(MediaAccess.Public);
    await assets.create(ready);
    await assets.create(removed);
    await assets.create(image);
    await assets.save(removed.remove(new Date()).instance);

    const result = await documents.execute([
      ready.id,
      removed.id,
      image.id,
      randomUUID(),
    ]);
    expect(result.instance).toEqual([
      { mediaId: ready.id, mimeType: 'application/pdf', byteSize: 4321 },
    ]);
  });

  it('answers an empty list for no ids', async () => {
    expect((await documents.execute([])).instance).toEqual([]);
  });
});
