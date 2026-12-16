import 'dotenv/config';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { PrismaService } from '../../../../../db/prisma.service';
import type { TestAccount } from '../../../../access/controller/__tests__/mock/access-e2e.mock';
import { InMemoryFileStorage } from '../../../../media/provider/__tests__/mock/in-memory-file-storage';
import { ClubReadingPrisma } from '../../../provider/club-reading.prisma';
import {
  type ClubReadingCast,
  cleanupClubReadingCast,
  clubDay,
  createClubE2eApp,
  PDF_BYTES,
  readingVersion,
  type SeededClub,
  seedClubReadingCast,
  stageFields,
} from '../mock/club-e2e.mock';

type MaterialView = { id: string; availableOn: string | null };
type StageView = { id: string; materials: MaterialView[] | null };

// Needs Postgres with the migrations applied and JWT_SECRET in .env; both file storages are in memory.
describe('Club reading access API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let cast: ClubReadingCast;

  const bearer = (account: TestAccount) => ({
    Authorization: `Bearer ${account.token}`,
  });
  const readingsOf = (club: SeededClub) =>
    `/api/v1/clubs/${club.slug}/readings`;

  /** Starts a reading as the owner and answers its path. */
  async function startReading(
    club: SeededClub,
    startsOn: string,
    firstStage: Record<string, unknown>,
  ): Promise<string> {
    const started = await request(app.getHttpServer())
      .post(readingsOf(club))
      .set(bearer(cast.owner))
      .send({ workId: cast.work.workId, startsOn, firstStage })
      .expect(201);
    return `${readingsOf(club)}/${String(started.body.slug)}`;
  }

  beforeAll(async () => {
    app = await createClubE2eApp(new InMemoryFileStorage());
    prisma = app.get(PrismaService);
    cast = await seedClubReadingCast(app, 'club-reading-access');
  });

  afterAll(async () => {
    await cleanupClubReadingCast(prisma, cast);
    await app.close();
  });

  test('only a manager with the readings grant starts a reading', async () => {
    const server = app.getHttpServer();
    const body = {
      workId: cast.work.workId,
      startsOn: clubDay(2),
      firstStage: stageFields(1, 100, clubDay(9)),
    };

    for (const refused of [cast.member, cast.moderatorWithoutGrant]) {
      const answer = await request(server)
        .post(readingsOf(cast.publicClub))
        .set(bearer(refused))
        .send(body)
        .expect(403);
      expect(answer.body.message).toEqual(['CLUB_READING_FORBIDDEN']);
    }
    await request(server)
      .post(readingsOf(cast.publicClub))
      .set(bearer(cast.moderator))
      .send(body)
      .expect(201);
  });

  test('a broken schedule answers 400 with the violation details', async () => {
    const server = app.getHttpServer();
    const reading = await startReading(
      cast.publicClub,
      clubDay(2),
      stageFields(1, 148, clubDay(9)),
    );

    const overlap = await request(server)
      .post(`${reading}/stages`)
      .set(bearer(cast.owner))
      .send({
        stage: stageFields(140, 200, clubDay(16)),
        expectedUpdatedAt: await readingVersion(app, reading, cast.owner),
      })
      .expect(400);
    expect(overlap.body.message).toEqual(['CLUB_READING_STAGE_OVERLAP']);
    expect(overlap.body.details).toEqual([
      { stage: 2, previousStage: 1, previousPageTo: 148 },
    ]);

    const outOfOrder = await request(server)
      .post(`${reading}/stages`)
      .set(bearer(cast.owner))
      .send({
        stage: stageFields(149, 200, clubDay(8)),
        expectedUpdatedAt: await readingVersion(app, reading, cast.owner),
      })
      .expect(400);
    expect(outOfOrder.body.message).toEqual([
      'CLUB_READING_DISCUSSION_OUT_OF_ORDER',
    ]);
    expect(outOfOrder.body.details).toEqual([
      {
        stage: 2,
        neighborStage: 1,
        neighborDate: clubDay(9),
        mustBe: 'after',
      },
    ]);
  });

  test('a reading whose discussion already happened is not removed', async () => {
    const reading = await startReading(
      cast.publicClub,
      clubDay(-10),
      stageFields(1, 100, clubDay(-3)),
    );

    const answer = await request(app.getHttpServer())
      .delete(reading)
      .set(bearer(cast.owner))
      .expect(409);
    expect(answer.body.message).toEqual(['CLUB_READING_HAS_HISTORY']);
  });

  test('two edits built from the same loaded reading: one saves, the other answers 409', async () => {
    const server = app.getHttpServer();
    const reading = await startReading(
      cast.publicClub,
      clubDay(2),
      stageFields(1, 100, clubDay(9)),
    );
    const view = await request(server)
      .get(reading)
      .set(bearer(cast.owner))
      .expect(200);
    const stageId = String(view.body.stages[0].id);
    const expectedUpdatedAt = String(view.body.updatedAt);

    // Both requests load the reading before either saves it.
    const repository = app.get(ClubReadingPrisma);
    const load = repository.findLiveBySlug.bind(repository);
    let loads = 0;
    let releaseLoads = (): void => undefined;
    const bothLoaded = new Promise<void>((resolve) => {
      releaseLoads = resolve;
    });
    const spy = jest
      .spyOn(repository, 'findLiveBySlug')
      .mockImplementation(async (clubId, slug) => {
        const found = await load(clubId, slug);
        loads += 1;
        if (loads === 2) releaseLoads();
        await bothLoaded;
        return found;
      });

    try {
      const answers = await Promise.all(
        [110, 120].map((pageTo) =>
          request(server)
            .patch(`${reading}/stages/${stageId}`)
            .set(bearer(cast.owner))
            .send({
              stage: stageFields(1, pageTo, clubDay(9)),
              expectedUpdatedAt,
            }),
        ),
      );
      expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
      const conflict = answers.find((answer) => answer.status === 409);
      expect(conflict?.body.message).toEqual(['CLUB_READING_CONFLICT']);
    } finally {
      spy.mockRestore();
    }
  });

  test('an edit from a page loaded before another manager saved answers 409 CLUB_READING_CONFLICT', async () => {
    const server = app.getHttpServer();
    const reading = await startReading(
      cast.publicClub,
      clubDay(2),
      stageFields(1, 100, clubDay(9)),
    );
    await request(server)
      .post(`${reading}/stages`)
      .set(bearer(cast.owner))
      .send({
        stage: stageFields(101, 200, clubDay(16)),
        expectedUpdatedAt: await readingVersion(app, reading, cast.owner),
      })
      .expect(201);

    // Manager A (the owner) loads the page; manager B (the moderator) then saves stage 2.
    const loadedByA = await request(server)
      .get(reading)
      .set(bearer(cast.owner))
      .expect(200);
    const stage2 = String(loadedByA.body.stages[1].id);
    const staleVersion = String(loadedByA.body.updatedAt);
    expect(Number.isNaN(Date.parse(staleVersion))).toBe(false);
    await request(server)
      .patch(`${reading}/stages/${stage2}`)
      .set(bearer(cast.moderator))
      .send({
        stage: stageFields(101, 210, clubDay(16)),
        expectedUpdatedAt: await readingVersion(app, reading, cast.moderator),
      })
      .expect(200);

    const stale = await request(server)
      .patch(`${reading}/stages/${stage2}`)
      .set(bearer(cast.owner))
      .send({
        stage: stageFields(101, 220, clubDay(16)),
        expectedUpdatedAt: staleVersion,
      })
      .expect(409);
    expect(stale.body.message).toEqual(['CLUB_READING_CONFLICT']);
    const after = await request(server)
      .get(reading)
      .set(bearer(cast.owner))
      .expect(200);
    expect(after.body.stages[1].pageTo).toBe(210);

    const staleRemoval = await request(server)
      .delete(`${reading}/stages/${stage2}`)
      .query({ expectedUpdatedAt: staleVersion })
      .set(bearer(cast.owner))
      .expect(409);
    expect(staleRemoval.body.message).toEqual(['CLUB_READING_CONFLICT']);
    const staleBook = await request(server)
      .put(`${reading}/book`)
      .set(bearer(cast.owner))
      .send({ workId: cast.work.workId, expectedUpdatedAt: staleVersion })
      .expect(409);
    expect(staleBook.body.message).toEqual(['CLUB_READING_CONFLICT']);
  });

  test('a public club shows its readings to anyone, a private club only to its members', async () => {
    const server = app.getHttpServer();
    const open = await startReading(
      cast.publicClub,
      clubDay(-1),
      stageFields(1, 100, clubDay(6)),
    );
    const link = await request(server)
      .post(`${open}/materials`)
      .set(bearer(cast.owner))
      .field('title', 'Guia de leitura')
      .field('stageId', '')
      .field('url', 'https://example.com/guia')
      .expect(201);

    const anonymous = await request(server).get(open).expect(200);
    expect(anonymous.body.wholeReadingMaterials).toBeNull();
    expect(anonymous.body.canManage).toBe(false);
    const member = await request(server)
      .get(open)
      .set(bearer(cast.member))
      .expect(200);
    expect(member.body.wholeReadingMaterials).toEqual([
      expect.objectContaining({ id: link.body.materialId, kind: 'link' }),
    ]);

    const outsiderDownload = await request(server)
      .get(`${open}/materials/${String(link.body.materialId)}/download`)
      .set(bearer(cast.outsider))
      .expect(403);
    expect(outsiderDownload.body.message).toEqual(['CLUB_READING_FORBIDDEN']);

    const hidden = await startReading(
      cast.privateClub,
      clubDay(-1),
      stageFields(1, 100, clubDay(6)),
    );
    for (const headers of [{}, bearer(cast.outsider)]) {
      const answer = await request(server).get(hidden).set(headers).expect(404);
      expect(answer.body.message).toEqual(['CLUB_READING_NOT_FOUND']);
      const list = await request(server)
        .get(`${readingsOf(cast.privateClub)}/current`)
        .set(headers)
        .expect(404);
      expect(list.body.message).toEqual(['CLUB_READING_NOT_FOUND']);
    }
    await request(server).get(hidden).set(bearer(cast.member)).expect(200);
  });

  test('a stage material stays hidden from members until its stage starts; the owner sees and opens it', async () => {
    const server = app.getHttpServer();
    // Stage 1 is discussed today, so stage 2 starts tomorrow.
    const reading = await startReading(
      cast.publicClub,
      clubDay(-6),
      stageFields(1, 100, clubDay(0)),
    );
    const second = await request(server)
      .post(`${reading}/stages`)
      .set(bearer(cast.owner))
      .send({
        stage: stageFields(101, 200, clubDay(7)),
        expectedUpdatedAt: await readingVersion(app, reading, cast.owner),
      })
      .expect(201);
    const material = await request(server)
      .post(`${reading}/materials`)
      .set(bearer(cast.owner))
      .field('stageId', String(second.body.stageId))
      .field('title', 'Resumo da etapa 2')
      .attach('file', PDF_BYTES, 'resumo.pdf')
      .expect(201);
    const materialId = String(material.body.materialId);
    const stageOf = (stages: StageView[]) =>
      stages.find((stage) => stage.id === second.body.stageId);

    const memberView = await request(server)
      .get(reading)
      .set(bearer(cast.member))
      .expect(200);
    expect(stageOf(memberView.body.stages)?.materials).toEqual([]);
    const refused = await request(server)
      .get(`${reading}/materials/${materialId}/download`)
      .set(bearer(cast.member))
      .expect(403);
    expect(refused.body.message).toEqual([
      'CLUB_READING_MATERIAL_NOT_YET_AVAILABLE',
    ]);
    expect(refused.body.details).toEqual([{ availableOn: clubDay(1) }]);

    const ownerView = await request(server)
      .get(reading)
      .set(bearer(cast.owner))
      .expect(200);
    expect(stageOf(ownerView.body.stages)?.materials).toEqual([
      expect.objectContaining({ id: materialId, availableOn: clubDay(1) }),
    ]);
    await request(server)
      .get(`${reading}/materials/${materialId}/download`)
      .set(bearer(cast.owner))
      .expect(200);
  });
});
