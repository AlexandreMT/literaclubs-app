import 'dotenv/config';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { PrismaService } from '../../../../../db/prisma.service';
import { InMemoryFileStorage } from '../../../../media/provider/__tests__/mock/in-memory-file-storage';
import { InMemoryPrivateFileStorage } from '../../../../media/provider/__tests__/mock/in-memory-private-file-storage';
import {
  type ClubReadingCast,
  cleanupClubReadingCast,
  clubDay,
  createClubE2eApp,
  PDF_BYTES,
  readingVersion,
  seedClubReadingCast,
  stageFields,
} from '../mock/club-e2e.mock';

// Needs Postgres with the migrations applied and JWT_SECRET in .env; both file storages are in memory.
describe('Club reading materials API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let privateStorage: InMemoryPrivateFileStorage;
  let cast: ClubReadingCast;
  let reading: string;
  let stageIds: string[];

  const owner = () => ({ Authorization: `Bearer ${cast.owner.token}` });
  const storedAssets = () =>
    prisma.client.mediaAsset.count({ where: { ownerId: cast.owner.id } });

  beforeAll(async () => {
    privateStorage = new InMemoryPrivateFileStorage();
    app = await createClubE2eApp(new InMemoryFileStorage(), privateStorage);
    prisma = app.get(PrismaService);
    cast = await seedClubReadingCast(app, 'club-reading-materials');

    const server = app.getHttpServer();
    const base = `/api/v1/clubs/${cast.publicClub.slug}/readings`;
    const started = await request(server)
      .post(base)
      .set(owner())
      .send({
        workId: cast.work.workId,
        startsOn: clubDay(1),
        firstStage: stageFields(1, 100, clubDay(8)),
      })
      .expect(201);
    reading = `${base}/${String(started.body.slug)}`;
    await request(server)
      .post(`${reading}/stages`)
      .set(owner())
      .send({
        stage: stageFields(101, 200, clubDay(15)),
        expectedUpdatedAt: await readingVersion(app, reading, cast.owner),
      })
      .expect(201);
    const view = await request(server).get(reading).set(owner()).expect(200);
    stageIds = (view.body.stages as { id: string }[]).map((stage) => stage.id);
  });

  afterAll(async () => {
    await cleanupClubReadingCast(prisma, cast);
    await app.close();
  });

  test('refused uploads store no file and no media asset', async () => {
    const server = app.getHttpServer();
    const assetsBefore = await storedAssets();
    const upload = () =>
      request(server)
        .post(`${reading}/materials`)
        .set(owner())
        .field('stageId', stageIds[0])
        .field('title', 'Anexo');

    const tooLarge = await upload()
      .attach('file', Buffer.alloc(11 * 1024 * 1024, 1), 'enorme.pdf')
      .expect(400);
    expect(tooLarge.body.message).toEqual(['DOCUMENT_TOO_LARGE']);
    expect(tooLarge.body.details[0].maxBytes).toBe(10485760);

    const empty = await upload()
      .attach('file', Buffer.alloc(0), 'vazio.pdf')
      .expect(400);
    expect(empty.body.message).toEqual(['DOCUMENT_INVALID_TYPE']);

    const gif = await upload()
      .attach('file', Buffer.from('GIF89a\x01\x00\x01\x00'), 'imagem.pdf')
      .expect(400);
    expect(gif.body.message).toEqual(['DOCUMENT_INVALID_TYPE']);

    const both = await upload()
      .field('url', 'https://example.com/guia')
      .attach('file', PDF_BYTES, 'resumo.pdf')
      .expect(400);
    expect(both.body.message).toEqual(['CLUB_READING_MATERIAL_KIND_INVALID']);

    expect(privateStorage.files.size).toBe(0);
    expect(await storedAssets()).toBe(assetsBefore);
  });

  test('removing a material or a stage removes its file', async () => {
    const server = app.getHttpServer();
    const keyOf = async (materialId: string): Promise<string> => {
      const material =
        await prisma.client.clubReadingMaterial.findUniqueOrThrow({
          where: { id: materialId },
        });
      const asset = await prisma.client.mediaAsset.findUniqueOrThrow({
        where: { id: material.mediaId! },
      });
      return asset.storageKey;
    };
    const addPdf = async (stageId: string): Promise<string> => {
      const added = await request(server)
        .post(`${reading}/materials`)
        .set(owner())
        .field('stageId', stageId)
        .field('title', 'Resumo')
        .attach('file', PDF_BYTES, 'resumo.pdf')
        .expect(201);
      return String(added.body.materialId);
    };

    const first = await addPdf(stageIds[0]);
    const firstKey = await keyOf(first);
    expect(privateStorage.files.has(firstKey)).toBe(true);
    await request(server)
      .delete(`${reading}/materials/${first}`)
      .set(owner())
      .expect(204);
    expect(privateStorage.files.has(firstKey)).toBe(false);

    const second = await addPdf(stageIds[1]);
    const secondKey = await keyOf(second);
    expect(privateStorage.files.has(secondKey)).toBe(true);
    await request(server)
      .delete(`${reading}/stages/${stageIds[1]}`)
      .query({
        expectedUpdatedAt: await readingVersion(app, reading, cast.owner),
      })
      .set(owner())
      .expect(204);
    expect(privateStorage.files.has(secondKey)).toBe(false);

    const missing = await request(server)
      .delete(`${reading}/materials/${second}`)
      .set(owner())
      .expect(404);
    expect(missing.body.message).toEqual(['CLUB_READING_MATERIAL_NOT_FOUND']);
  });

  test('video material returns parsed video to authorized viewers and stays hidden on upcoming stage for members and non-members', async () => {
    const server = app.getHttpServer();
    const member = { Authorization: `Bearer ${cast.member.token}` };

    const badRole = await request(server)
      .post(`${reading}/materials`)
      .set(owner())
      .field('kind', 'video')
      .field('title', 'Live sem tipo')
      .field('url', 'https://www.youtube.com/live/dQw4w9WgXcQ')
      .expect(400);
    expect(badRole.body.message).toEqual([
      'CLUB_READING_MATERIAL_VIDEO_ROLE_INVALID',
    ]);

    const added = await request(server)
      .post(`${reading}/materials`)
      .set(owner())
      .field('stageId', stageIds[0])
      .field('kind', 'video')
      .field('videoRole', 'live')
      .field('title', 'Live de abertura')
      .field('url', 'https://www.youtube.com/live/dQw4w9WgXcQ')
      .expect(201);
    const materialId = String(added.body.materialId);

    const ownerView = await request(server)
      .get(reading)
      .set(owner())
      .expect(200);
    const ownerVideo = ownerView.body.stages[0].materials.find(
      (m: { id: string }) => m.id === materialId,
    );
    expect(ownerVideo).toMatchObject({
      kind: 'video',
      videoRole: 'live',
      video: {
        provider: 'youtube',
        videoId: 'dQw4w9WgXcQ',
        embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
      },
    });

    // Stage 1 starts tomorrow (`clubDay(1)`), so an active member sees no materials yet, and a visitor sees null.
    const memberView = await request(server)
      .get(reading)
      .set(member)
      .expect(200);
    expect(memberView.body.stages[0].materials).toEqual([]);

    const visitorView = await request(server).get(reading).expect(200);
    expect(visitorView.body.stages[0].materials).toBeNull();
  });
});
