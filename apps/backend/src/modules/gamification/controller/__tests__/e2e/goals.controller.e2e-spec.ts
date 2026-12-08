import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { GamificationErrors } from '@literaclubs/gamification';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { ApiExceptionFilter } from '../../../../../shared/errors/api-exception.filter';
import { applyApiPrefix } from '../../../../../shared/http/api-prefix.config';
import {
  createTestAccount,
  type TestAccount,
} from '../../../../access/controller/__tests__/mock/access-e2e.mock';
import { FakeBookSource } from '../../../../catalog/controller/__tests__/mock/catalog-e2e.mock';
import { BrasilApiBookMetadata } from '../../../../catalog/provider/brasil-api-book-metadata.provider';
import { OpenLibraryBookMetadata } from '../../../../catalog/provider/open-library-book-metadata.provider';
import {
  cleanupLibrary,
  seedWork,
} from '../../../../library/controller/__tests__/mock/library-e2e.mock';
import { GAMIFICATION_CLOCK } from '../../../gamification.module';

// Needs Postgres with the migrations applied and JWT_SECRET in .env.
describe('GoalsController (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let accountA: TestAccount;
  let accountB: TestAccount;
  let currentNow = new Date('2026-12-07T12:00:00.000Z');

  const bearer = (token: string) => ({
    Authorization: `Bearer ${token}`,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(OpenLibraryBookMetadata)
      .useValue(new FakeBookSource())
      .overrideProvider(BrasilApiBookMetadata)
      .useValue(new FakeBookSource())
      .overrideProvider(GAMIFICATION_CLOCK)
      .useValue(() => currentNow)
      .compile();

    app = moduleRef.createNestApplication<INestApplication<App>>();
    app.useGlobalFilters(new ApiExceptionFilter());
    applyApiPrefix(app);
    await app.init();

    prisma = app.get(PrismaService);
    accountA = await createTestAccount(app, `goals-a-${randomUUID()}`);
    accountB = await createTestAccount(app, `goals-b-${randomUUID()}`);
  });

  afterAll(async () => {
    const ids = [accountA?.id, accountB?.id].filter(
      (id): id is string => typeof id === 'string',
    );
    try {
      if (ids.length > 0) {
        await prisma.client.readingGoal.deleteMany({
          where: { accountId: { in: ids } },
        });
        await prisma.client.goalSettings.deleteMany({
          where: { accountId: { in: ids } },
        });
        await cleanupLibrary(prisma, ids);
      }
    } finally {
      await app.close();
    }
  });

  test('without a token answers 401', async () => {
    const server = app.getHttpServer();
    await request(server).get('/api/v1/goals/reading/2026').expect(401);
    await request(server)
      .put('/api/v1/goals/reading/2026')
      .send({ targetBooks: 12 })
      .expect(401);
    await request(server).delete('/api/v1/goals/reading/2026').expect(401);
    await request(server)
      .put('/api/v1/goals/settings')
      .send({ goalsEnabled: false })
      .expect(401);
  });

  test('set, read and remove a goal; progress counts the account’s finished readings', async () => {
    const server = app.getHttpServer();
    const authA = bearer(accountA.token);

    // Seed 2 finished readings in 2026, 1 finished reading in 2025, and 1 to_read book through the library routes
    const book2026One = await seedWork(app, accountA.token);
    const book2026Two = await seedWork(app, accountA.token);
    const book2025 = await seedWork(app, accountA.token);
    const bookToRead = await seedWork(app, accountA.token);

    await request(server)
      .post('/api/v1/library/books')
      .set(authA)
      .send({
        workId: book2026One.workId,
        choice: 'read',
        finishedOn: '2026-03-10',
      })
      .expect(201);

    await request(server)
      .post('/api/v1/library/books')
      .set(authA)
      .send({
        workId: book2026Two.workId,
        choice: 'read',
        finishedOn: '2026-08-20',
      })
      .expect(201);

    await request(server)
      .post('/api/v1/library/books')
      .set(authA)
      .send({
        workId: book2025.workId,
        choice: 'read',
        finishedOn: '2025-12-30',
      })
      .expect(201);

    await request(server)
      .post('/api/v1/library/books')
      .set(authA)
      .send({ workId: bookToRead.workId, choice: 'to_read' })
      .expect(201);

    const beforeGoal = await request(server)
      .get('/api/v1/goals/reading/2026')
      .set(authA)
      .expect(200);
    expect(beforeGoal.body).toEqual({
      year: 2026,
      enabled: true,
      finished: 2,
      reached: false,
    });
    expect('target' in beforeGoal.body).toBe(false);

    const setRes = await request(server)
      .put('/api/v1/goals/reading/2026')
      .set(authA)
      .send({ targetBooks: 5 })
      .expect(200);
    expect(setRes.body).toEqual({
      year: 2026,
      enabled: true,
      target: 5,
      finished: 2,
      reached: false,
    });

    const getRes = await request(server)
      .get('/api/v1/goals/reading/2026')
      .set(authA)
      .expect(200);
    expect(getRes.body).toEqual({
      year: 2026,
      enabled: true,
      target: 5,
      finished: 2,
      reached: false,
    });

    const reachedRes = await request(server)
      .put('/api/v1/goals/reading/2026')
      .set(authA)
      .send({ targetBooks: 2 })
      .expect(200);
    expect(reachedRes.body).toEqual({
      year: 2026,
      enabled: true,
      target: 2,
      finished: 2,
      reached: true,
    });

    await request(server)
      .delete('/api/v1/goals/reading/2026')
      .set(authA)
      .expect(204);

    // Removing when absent is idempotent
    await request(server)
      .delete('/api/v1/goals/reading/2026')
      .set(authA)
      .expect(204);

    const afterDelete = await request(server)
      .get('/api/v1/goals/reading/2026')
      .set(authA)
      .expect(200);
    expect(afterDelete.body).toEqual({
      year: 2026,
      enabled: true,
      finished: 2,
      reached: false,
    });
    expect('target' in afterDelete.body).toBe(false);
  });

  test('account B does not see account A’s goal', async () => {
    const server = app.getHttpServer();
    const authA = bearer(accountA.token);
    const authB = bearer(accountB.token);

    await request(server)
      .put('/api/v1/goals/reading/2026')
      .set(authA)
      .send({ targetBooks: 12 })
      .expect(200);

    const bProgress = await request(server)
      .get('/api/v1/goals/reading/2026')
      .set(authB)
      .expect(200);
    expect(bProgress.body).toEqual({
      year: 2026,
      enabled: true,
      finished: 0,
      reached: false,
    });
    expect('target' in bProgress.body).toBe(false);

    // Account B deleting or toggling settings does not affect Account A
    await request(server)
      .delete('/api/v1/goals/reading/2026')
      .set(authB)
      .expect(204);
    await request(server)
      .put('/api/v1/goals/settings')
      .set(authB)
      .send({ goalsEnabled: false })
      .expect(204);

    const aProgress = await request(server)
      .get('/api/v1/goals/reading/2026')
      .set(authA)
      .expect(200);
    expect(aProgress.body).toMatchObject({
      year: 2026,
      enabled: true,
      target: 12,
    });
  });

  test('goals off: GET has enabled false and no target', async () => {
    const server = app.getHttpServer();
    const authA = bearer(accountA.token);

    await request(server)
      .put('/api/v1/goals/reading/2026')
      .set(authA)
      .send({ targetBooks: 10 })
      .expect(200);

    await request(server)
      .put('/api/v1/goals/settings')
      .set(authA)
      .send({ goalsEnabled: false })
      .expect(204);

    const disabledGet = await request(server)
      .get('/api/v1/goals/reading/2026')
      .set(authA)
      .expect(200);
    expect(disabledGet.body).toEqual({
      year: 2026,
      enabled: false,
      finished: 2,
      reached: false,
    });
    expect('target' in disabledGet.body).toBe(false);

    await request(server)
      .put('/api/v1/goals/settings')
      .set(authA)
      .send({ goalsEnabled: true })
      .expect(204);

    const reEnabledGet = await request(server)
      .get('/api/v1/goals/reading/2026')
      .set(authA)
      .expect(200);
    expect(reEnabledGet.body).toEqual({
      year: 2026,
      enabled: true,
      target: 10,
      finished: 2,
      reached: false,
    });
  });

  test('PUT /goals/reading/2028 in 2026: 400 GOAL_YEAR_INVALID and validates target/non-integer year/settings', async () => {
    const server = app.getHttpServer();
    const authA = bearer(accountA.token);
    currentNow = new Date('2026-12-07T12:00:00.000Z');

    // Next year (2027) is allowed in December 2026
    const nextYear = await request(server)
      .put('/api/v1/goals/reading/2027')
      .set(authA)
      .send({ targetBooks: 8 })
      .expect(200);
    expect(nextYear.body).toEqual({
      year: 2027,
      enabled: true,
      target: 8,
      finished: 0,
      reached: false,
    });

    const tooFar = await request(server)
      .put('/api/v1/goals/reading/2028')
      .set(authA)
      .send({ targetBooks: 8 })
      .expect(400);
    expect(tooFar.body.message).toEqual([GamificationErrors.GOAL_YEAR_INVALID]);

    const getTooFar = await request(server)
      .get('/api/v1/goals/reading/2028')
      .set(authA)
      .expect(400);
    expect(getTooFar.body.message).toEqual([
      GamificationErrors.GOAL_YEAR_INVALID,
    ]);

    const deleteTooEarly = await request(server)
      .delete('/api/v1/goals/reading/1999')
      .set(authA)
      .expect(400);
    expect(deleteTooEarly.body.message).toEqual([
      GamificationErrors.GOAL_YEAR_INVALID,
    ]);

    for (const nonIntYear of ['abc', '2026.5', '2026abc']) {
      const getBad = await request(server)
        .get(`/api/v1/goals/reading/${nonIntYear}`)
        .set(authA)
        .expect(400);
      expect(getBad.body.message).toEqual([
        GamificationErrors.GOAL_YEAR_INVALID,
      ]);

      const putBad = await request(server)
        .put(`/api/v1/goals/reading/${nonIntYear}`)
        .set(authA)
        .send({ targetBooks: 10 })
        .expect(400);
      expect(putBad.body.message).toEqual([
        GamificationErrors.GOAL_YEAR_INVALID,
      ]);

      const delBad = await request(server)
        .delete(`/api/v1/goals/reading/${nonIntYear}`)
        .set(authA)
        .expect(400);
      expect(delBad.body.message).toEqual([
        GamificationErrors.GOAL_YEAR_INVALID,
      ]);
    }

    for (const badTarget of [0, -3, 2.5, 1001, '12', undefined]) {
      const res = await request(server)
        .put('/api/v1/goals/reading/2026')
        .set(authA)
        .send(badTarget === undefined ? {} : { targetBooks: badTarget })
        .expect(400);
      expect(res.body.message).toEqual([
        GamificationErrors.GOAL_TARGET_INVALID,
      ]);
    }

    for (const badPayload of [
      {},
      { goalsEnabled: 'false' },
      { goalsEnabled: 1 },
    ]) {
      const badSettings = await request(server)
        .put('/api/v1/goals/settings')
        .set(authA)
        .send(badPayload)
        .expect(400);
      expect(badSettings.body.message).toEqual(['INVALID_VALUE']);
    }
  });

  test('Swagger exposes the goals routes under the goals tag and drops scaffolded placeholders', () => {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().addBearerAuth().build(),
    );

    const goalsOperations = Object.entries(document.paths).flatMap(
      ([path, item]) =>
        (['get', 'post', 'put', 'patch', 'delete'] as const)
          .filter((method) => item[method]?.tags?.includes('goals'))
          .map((method) => `${method.toUpperCase()} ${path}`),
    );

    expect(goalsOperations.sort()).toEqual([
      'DELETE /api/v1/goals/reading/{year}',
      'GET /api/v1/goals/reading/{year}',
      'PUT /api/v1/goals/reading/{year}',
      'PUT /api/v1/goals/settings',
    ]);

    const placeholderOperations = Object.values(document.paths).flatMap(
      (item) =>
        (['get', 'post', 'put', 'patch', 'delete'] as const).filter((method) =>
          item[method]?.tags?.includes('gamification'),
        ),
    );
    expect(placeholderOperations).toHaveLength(0);

    const schemas = document.components?.schemas ?? {};
    expect(schemas).toHaveProperty('ReadingGoalProgressResponse');
    expect(schemas).toHaveProperty('SetReadingGoalBody');
    expect(schemas).toHaveProperty('SetGoalsEnabledBody');
  });
});
