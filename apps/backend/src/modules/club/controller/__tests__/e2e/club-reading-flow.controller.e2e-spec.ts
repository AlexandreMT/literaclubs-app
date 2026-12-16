import 'dotenv/config';
import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { App } from 'supertest/types';
import { PrismaService } from '../../../../../db/prisma.service';
import type { TestAccount } from '../../../../access/controller/__tests__/mock/access-e2e.mock';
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
describe('Club reading flow API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let privateStorage: InMemoryPrivateFileStorage;
  let cast: ClubReadingCast;

  const bearer = (account: TestAccount) => ({
    Authorization: `Bearer ${account.token}`,
  });

  beforeAll(async () => {
    privateStorage = new InMemoryPrivateFileStorage();
    app = await createClubE2eApp(new InMemoryFileStorage(), privateStorage);
    prisma = app.get(PrismaService);
    cast = await seedClubReadingCast(app, 'club-reading-flow');
  });

  afterAll(async () => {
    await cleanupClubReadingCast(prisma, cast);
    await app.close();
  });

  test('an owner starts a reading, schedules it, adds materials and concludes it', async () => {
    const server = app.getHttpServer();
    const base = `/api/v1/clubs/${cast.publicClub.slug}/readings`;

    const started = await request(server)
      .post(base)
      .set(bearer(cast.owner))
      .send({
        workId: cast.work.workId,
        startsOn: clubDay(0),
        firstStage: stageFields(1, 120, clubDay(7)),
      })
      .expect(201);
    const slug = String(started.body.slug);
    expect(slug).toMatch(/^dom-casmurro-/);
    const reading = `${base}/${slug}`;

    await request(server)
      .post(`${reading}/stages`)
      .set(bearer(cast.owner))
      .send({
        stage: stageFields(121, 240, clubDay(14)),
        expectedUpdatedAt: await readingVersion(app, reading, cast.owner),
      })
      .expect(201);
    const third = await request(server)
      .post(`${reading}/stages`)
      .set(bearer(cast.owner))
      .send({
        stage: stageFields(241, 368, clubDay(21)),
        expectedUpdatedAt: await readingVersion(app, reading, cast.owner),
      })
      .expect(201);
    expect(third.body).toEqual({ stageId: expect.any(String) });

    const view = await request(server)
      .get(reading)
      .set(bearer(cast.owner))
      .expect(200);
    const stageIds = (view.body.stages as { id: string }[]).map((s) => s.id);
    expect(stageIds).toHaveLength(3);
    expect(stageIds[2]).toBe(third.body.stageId);

    const link = await request(server)
      .post(`${reading}/materials`)
      .set(bearer(cast.owner))
      .field('stageId', stageIds[0])
      .field('title', 'Guia de leitura')
      .field('url', 'https://example.com/guia')
      .expect(201);
    expect(link.body).toEqual({ materialId: expect.any(String) });
    const pdf = await request(server)
      .post(`${reading}/materials`)
      .set(bearer(cast.owner))
      .field('stageId', stageIds[0])
      .field('title', 'Resumo')
      .field('description', 'Resumo do primeiro capítulo')
      .attach('file', PDF_BYTES, 'resumo.pdf')
      .expect(201);
    const pdfId = String(pdf.body.materialId);

    const current = await request(server)
      .get(`${base}/current`)
      .set(bearer(cast.member))
      .expect(200);
    expect(current.body.canManage).toBe(false);
    expect(current.body.readings).toEqual([
      expect.objectContaining({
        slug,
        stageCount: 3,
        currentStage: expect.objectContaining({ position: 1 }),
        book: expect.objectContaining({
          title: cast.work.title,
          totalPages: 368,
        }),
      }),
    ]);

    const download = await request(server)
      .get(`${reading}/materials/${pdfId}/download`)
      .set(bearer(cast.member))
      .expect(200);
    const url = String(download.body.url);
    expect(url).toMatch(/^http:\/\/private\.test\//);
    const key = decodeURIComponent(
      url.replace('http://private.test/', '').split('?')[0],
    );
    expect(privateStorage.files.has(key)).toBe(true);

    await request(server)
      .post(`${reading}/conclude`)
      .set(bearer(cast.owner))
      .expect(204);
    const late = await request(server)
      .patch(`${reading}/stages/${stageIds[1]}`)
      .set(bearer(cast.owner))
      .send({
        stage: stageFields(121, 250, clubDay(14)),
        expectedUpdatedAt: await readingVersion(app, reading, cast.owner),
      })
      .expect(409);
    expect(late.body.message).toEqual(['CLUB_READING_CONCLUDED']);
  });

  test('the book of a scheduled reading changes, and a reading with nothing discussed is removed', async () => {
    const server = app.getHttpServer();
    const base = `/api/v1/clubs/${cast.publicClub.slug}/readings`;
    const started = await request(server)
      .post(base)
      .set(bearer(cast.owner))
      .send({
        workId: cast.work.workId,
        editionId: cast.work.editionId,
        startsOn: clubDay(3),
        firstStage: stageFields(1, 100, clubDay(10)),
      })
      .expect(201);
    const reading = `${base}/${String(started.body.slug)}`;

    await request(server)
      .put(`${reading}/book`)
      .set(bearer(cast.owner))
      .send({
        workId: cast.work.workId,
        expectedUpdatedAt: await readingVersion(app, reading, cast.owner),
      })
      .expect(204);
    await request(server).delete(reading).set(bearer(cast.owner)).expect(204);
    const gone = await request(server)
      .get(reading)
      .set(bearer(cast.owner))
      .expect(404);
    expect(gone.body.message).toEqual(['CLUB_READING_NOT_FOUND']);
  });

  test('the Swagger document lists every club reading route', () => {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().addBearerAuth().build(),
    );
    const root = '/api/v1/clubs/{slug}/readings';
    expect(Object.keys(document.paths)).toEqual(
      expect.arrayContaining([
        root,
        `${root}/current`,
        `${root}/{readingSlug}`,
        `${root}/{readingSlug}/book`,
        `${root}/{readingSlug}/stages`,
        `${root}/{readingSlug}/stages/{stageId}`,
        `${root}/{readingSlug}/materials`,
        `${root}/{readingSlug}/materials/{materialId}`,
        `${root}/{readingSlug}/materials/{materialId}/download`,
        `${root}/{readingSlug}/conclude`,
      ]),
    );
    const upload = document.paths[`${root}/{readingSlug}/materials`].post;
    expect(Object.keys(upload?.requestBody ?? {})).toContain('content');
    expect(JSON.stringify(upload?.requestBody)).toContain(
      'multipart/form-data',
    );
  });
});
