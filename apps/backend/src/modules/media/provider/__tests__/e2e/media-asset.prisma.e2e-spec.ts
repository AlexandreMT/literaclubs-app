import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { MediaAccess, MediaAsset, MediaAssetStatus } from '@literaclubs/media';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { MediaAssetPrisma } from '../../media-asset.prisma';
import { ImageUrlsPrisma } from '../../media-read.prisma';
import { S3FileStorage } from '../../s3-file-storage.provider';
import { InMemoryFileStorage } from '../mock/in-memory-file-storage';

// Needs Postgres with the migrations applied. The suite deletes only the rows it created.
describe('media asset adapters (e2e)', () => {
  let prisma: PrismaService;
  let assets: MediaAssetPrisma;
  let urls: ImageUrlsPrisma;
  let close: () => Promise<void>;
  const ids: string[] = [];

  const newAsset = (): MediaAsset => {
    const id = randomUUID();
    ids.push(id);
    return MediaAsset.create({
      id,
      ownerId: randomUUID(),
      storageKey: `club-covers/${id}.webp`,
      mimeType: 'image/webp',
      byteSize: 1234,
      width: 1600,
      height: 800,
      access: MediaAccess.Public,
      status: MediaAssetStatus.Ready,
      removedAt: null,
    });
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(S3FileStorage)
      .useValue(new InMemoryFileStorage())
      .compile();
    prisma = moduleRef.get(PrismaService);
    assets = moduleRef.get(MediaAssetPrisma);
    urls = moduleRef.get(ImageUrlsPrisma);
    close = () => moduleRef.close();
  });

  afterAll(async () => {
    await prisma.client.mediaAsset.deleteMany({ where: { id: { in: ids } } });
    await close();
  });

  it('creates an asset and finds it by id', async () => {
    const asset = newAsset();
    expect((await assets.create(asset)).isFailure).toBe(false);

    const found = await assets.findById(asset.id);
    expect(found.instance).not.toBeNull();
    expect(found.instance).toMatchObject({
      id: asset.id,
      ownerId: asset.ownerId,
      storageKey: asset.storageKey,
      mimeType: 'image/webp',
      byteSize: 1234,
      width: 1600,
      height: 800,
      access: MediaAccess.Public,
      status: MediaAssetStatus.Ready,
      removedAt: null,
    });
  });

  it('round-trips a private document with null dimensions', async () => {
    const id = randomUUID();
    ids.push(id);
    const document = MediaAsset.create({
      id,
      ownerId: randomUUID(),
      storageKey: `club-reading-materials/${id}.pdf`,
      mimeType: 'application/pdf',
      byteSize: 5000,
      width: null,
      height: null,
      access: MediaAccess.Private,
      status: MediaAssetStatus.Ready,
      removedAt: null,
    });
    expect((await assets.create(document)).isFailure).toBe(false);

    const found = (await assets.findById(id)).instance;
    expect(found).toMatchObject({
      id,
      mimeType: 'application/pdf',
      width: null,
      height: null,
      access: MediaAccess.Private,
    });
    expect(found?.isPrivate).toBe(true);
  });

  it('answers null for an unknown id', async () => {
    const found = await assets.findById(randomUUID());
    expect(found.isFailure).toBe(false);
    expect(found.instance).toBeNull();
  });

  it('persists the removed status and instant after remove', async () => {
    const asset = newAsset();
    await assets.create(asset);
    const now = new Date('2026-12-14T12:00:00.000Z');

    const removed = asset.remove(now).instance;
    expect((await assets.save(removed)).isFailure).toBe(false);

    const found = (await assets.findById(asset.id)).instance;
    expect(found?.status).toBe(MediaAssetStatus.Removed);
    expect(found?.removedAt).toEqual(now);
  });

  it('finds public URLs of ready assets only', async () => {
    const ready = newAsset();
    const removed = newAsset();
    await assets.create(ready);
    await assets.create(removed);
    await assets.save(removed.remove(new Date()).instance);

    const result = await urls.execute([ready.id, removed.id, randomUUID()]);
    expect(result.instance).toEqual([
      { mediaId: ready.id, url: `http://storage.test/${ready.storageKey}` },
    ]);
  });

  it('answers an empty list for no ids', async () => {
    expect((await urls.execute([])).instance).toEqual([]);
  });
});
