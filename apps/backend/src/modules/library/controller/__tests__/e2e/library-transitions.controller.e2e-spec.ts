import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  DisplayedShelf,
  LIBRARY_READING_FINISHED_EVENT,
  LibraryErrors,
  type LibraryReadingFinishedEvent,
  ReadingProgressSource,
  ReadingStatus,
  Shelf,
} from '@literaclubs/library';
import { TimeZone } from '@literaclubs/shared';
import { PrismaService } from '../../../../../db/prisma.service';
import { InProcessEventBus } from '../../../../../shared/events';
import {
  createTestAccount,
  type TestAccount,
} from '../../../../access/controller/__tests__/mock/access-e2e.mock';
import {
  cleanupLibrary,
  createLibraryE2eApp,
  seedWork,
} from '../mock/library-e2e.mock';

// Needs Postgres with the migrations applied and JWT_SECRET in .env.
describe('Library transitions (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let account: TestAccount;
  let otherAccount: TestAccount;
  const publishedFinished: LibraryReadingFinishedEvent[] = [];

  const bearer = (token = account.token) => ({
    Authorization: `Bearer ${token}`,
  });

  beforeAll(async () => {
    app = await createLibraryE2eApp();
    prisma = app.get(PrismaService);
    app
      .get(InProcessEventBus)
      .subscribe<LibraryReadingFinishedEvent>(LIBRARY_READING_FINISHED_EVENT, {
        handle: (event) => {
          publishedFinished.push(event);
        },
      });
    account = await createTestAccount(app, `library-trans-${randomUUID()}`);
    otherAccount = await createTestAccount(
      app,
      `library-trans-other-${randomUUID()}`,
    );
  });

  afterAll(async () => {
    await cleanupLibrary(prisma, [account.id, otherAccount.id]);
    await app.close();
  });

  test('without a token answers 401 on every transition route', async () => {
    const server = app.getHttpServer();
    await request(server)
      .put(`/api/v1/library/books/${randomUUID()}/shelf`)
      .send({ shelf: Shelf.WISHLIST })
      .expect(401);
    await request(server)
      .post(`/api/v1/library/books/${randomUUID()}/readings`)
      .send({ kind: 'start', startedOn: '2026-12-01' })
      .expect(401);
    await request(server)
      .put(`/api/v1/library/readings/${randomUUID()}/status`)
      .send({ status: ReadingStatus.PAUSED })
      .expect(401);
    await request(server)
      .post(`/api/v1/library/books/${randomUUID()}/undo`)
      .send({ undo: { kind: 'restore_shelf', shelf: Shelf.TO_READ } })
      .expect(401);
  });

  test('two parallel starts: one 201, one 409 OPEN_READING_EXISTS', async () => {
    const work = await seedWork(app, account.token);
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'to_read' })
      .expect(201);
    const bookId = String(added.body.bookId);

    const start = () =>
      request(app.getHttpServer())
        .post(`/api/v1/library/books/${bookId}/readings`)
        .set(bearer())
        .send({ kind: 'start', startedOn: '2026-12-01' });

    const [a, b] = await Promise.all([start(), start()]);
    const byStatus = [a, b].sort((left, right) => left.status - right.status);

    expect(byStatus.map((res) => res.status)).toEqual([201, 409]);
    expect(byStatus[1]!.body.message).toEqual([
      LibraryErrors.OPEN_READING_EXISTS,
    ]);
    expect(
      await prisma.client.reading.count({
        where: {
          libraryItemId: bookId,
          status: { in: [ReadingStatus.READING, ReadingStatus.PAUSED] },
        },
      }),
    ).toBe(1);
  });

  test('status of another account’s reading: 404 READING_NOT_FOUND', async () => {
    const work = await seedWork(app, otherAccount.token);
    await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer(otherAccount.token))
      .send({ workId: work.workId, choice: 'reading', startedOn: '2026-11-01' })
      .expect(201);

    const otherReading = await prisma.client.reading.findFirstOrThrow({
      where: {
        libraryItem: { accountId: otherAccount.id, workId: work.workId },
      },
    });

    const otherAttempt = await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${otherReading.id}/status`)
      .set(bearer())
      .send({ status: ReadingStatus.PAUSED })
      .expect(404);
    expect(otherAttempt.body.message).toEqual([
      LibraryErrors.READING_NOT_FOUND,
    ]);

    const missingAttempt = await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${randomUUID()}/status`)
      .set(bearer())
      .send({ status: ReadingStatus.PAUSED })
      .expect(404);
    expect(missingAttempt.body.message).toEqual([
      LibraryErrors.READING_NOT_FOUND,
    ]);

    const stored = await prisma.client.reading.findUniqueOrThrow({
      where: { id: otherReading.id },
    });
    expect(stored.status).toBe(ReadingStatus.READING);
  });

  test('pause → undo → reading again, same page', async () => {
    const work = await seedWork(app, account.token, {
      defaultPageCount: 250,
      secondPageCount: 340,
    });
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({
        workId: work.workId,
        editionId: work.secondEditionId,
        choice: 'to_read',
      })
      .expect(201);
    const bookId = String(added.body.bookId);

    await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({ kind: 'start', startedOn: '2026-11-10' })
      .expect(201);

    const reading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: bookId },
    });
    expect(reading.editionId).toBe(work.secondEditionId);
    expect(reading.totalPages).toBe(340);

    await prisma.client.reading.update({
      where: { id: reading.id },
      data: { progressKind: 'page', progressValue: 84 },
    });

    const paused = await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/status`)
      .set(bearer())
      .send({ status: ReadingStatus.PAUSED })
      .expect(200);
    expect(paused.body).toEqual({
      bookId,
      displayedShelf: DisplayedShelf.PAUSED,
      undo: {
        kind: 'restore_reading',
        readingId: reading.id,
        status: ReadingStatus.READING,
        progress: { kind: 'page', value: 84 },
        finishedOn: null,
      },
    });

    const undone = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/undo`)
      .set(bearer())
      .send({ undo: paused.body.undo })
      .expect(200);
    expect(undone.body).toEqual({
      bookId,
      displayedShelf: DisplayedShelf.READING,
      undo: null,
    });

    const restored = await prisma.client.reading.findUniqueOrThrow({
      where: { id: reading.id },
    });
    expect(restored.status).toBe(ReadingStatus.READING);
    expect(restored.progressKind).toBe('page');
    expect(restored.progressValue).toBe(84);
  });

  test('the undo of a start, replayed: second call 404 READING_NOT_FOUND', async () => {
    const work = await seedWork(app, account.token);
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'wishlist' })
      .expect(201);
    const bookId = String(added.body.bookId);

    const started = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({ kind: 'start', startedOn: '2026-12-01' })
      .expect(201);
    expect(started.body.displayedShelf).toBe(DisplayedShelf.READING);
    expect(started.body.undo).toEqual({
      kind: 'remove_reading',
      readingId: expect.any(String),
      shelf: Shelf.WISHLIST,
    });

    const firstUndo = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/undo`)
      .set(bearer())
      .send({ undo: started.body.undo })
      .expect(200);
    expect(firstUndo.body).toEqual({
      bookId,
      displayedShelf: DisplayedShelf.WISHLIST,
      undo: null,
    });

    const secondUndo = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/undo`)
      .set(bearer())
      .send({ undo: started.body.undo })
      .expect(404);
    expect(secondUndo.body.message).toEqual([LibraryErrors.READING_NOT_FOUND]);
  });

  test('Lido from Lendo without a date: 400 READING_FINISH_DATE_REQUIRED; with date emits library.reading_finished', async () => {
    const work = await seedWork(app, account.token, { defaultPageCount: 210 });
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'reading', startedOn: '2026-11-01' })
      .expect(201);
    const bookId = String(added.body.bookId);
    const reading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: bookId },
    });

    const missingDate = await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/status`)
      .set(bearer())
      .send({ status: ReadingStatus.FINISHED })
      .expect(400);
    expect(missingDate.body.message).toEqual([
      LibraryErrors.READING_FINISH_DATE_REQUIRED,
    ]);

    const beforeCount = publishedFinished.length;
    const finished = await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/status`)
      .set(bearer())
      .send({ status: ReadingStatus.FINISHED, finishedOn: '2026-12-01' })
      .expect(200);
    expect(finished.body.displayedShelf).toBe(DisplayedShelf.FINISHED);

    const newEvents = publishedFinished.slice(beforeCount);
    expect(
      newEvents.filter((event) => event.payload.readingId === reading.id),
    ).toHaveLength(1);
    expect(
      newEvents.find((event) => event.payload.readingId === reading.id)
        ?.payload,
    ).toEqual({
      accountId: account.id,
      workId: work.workId,
      readingId: reading.id,
      finishedOn: '2026-12-01',
    });
  });

  test('A ler and Desejados refused while reading: 409 SHELF_WITH_OPEN_READING', async () => {
    const work = await seedWork(app, account.token);
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'reading', startedOn: '2026-11-15' })
      .expect(201);
    const bookId = String(added.body.bookId);

    const toReadRes = await request(app.getHttpServer())
      .put(`/api/v1/library/books/${bookId}/shelf`)
      .set(bearer())
      .send({ shelf: Shelf.TO_READ })
      .expect(409);
    expect(toReadRes.body.message).toEqual([
      LibraryErrors.SHELF_WITH_OPEN_READING,
    ]);

    const wishlistRes = await request(app.getHttpServer())
      .put(`/api/v1/library/books/${bookId}/shelf`)
      .set(bearer())
      .send({ shelf: Shelf.WISHLIST })
      .expect(409);
    expect(wishlistRes.body.message).toEqual([
      LibraryErrors.SHELF_WITH_OPEN_READING,
    ]);
  });

  test('undo with a made-up shape: 400 UNDO_INVALID', async () => {
    const work = await seedWork(app, account.token);
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'to_read' })
      .expect(201);
    const bookId = String(added.body.bookId);

    const invalidShape = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/undo`)
      .set(bearer())
      .send({ undo: { kind: 'made_up', target: 123 } })
      .expect(400);
    expect(invalidShape.body.message).toEqual([LibraryErrors.UNDO_INVALID]);
  });

  test('moves shelf, marks read (emitting event), rejects invalid reading kind, and enforces book ownership', async () => {
    const work = await seedWork(app, account.token);
    const otherWork = await seedWork(app, otherAccount.token);

    const ownBook = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'to_read' })
      .expect(201);
    const bookId = String(ownBook.body.bookId);

    const otherBook = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer(otherAccount.token))
      .send({ workId: otherWork.workId, choice: 'to_read' })
      .expect(201);

    await request(app.getHttpServer())
      .put(`/api/v1/library/books/${otherBook.body.bookId}/shelf`)
      .set(bearer())
      .send({ shelf: Shelf.WISHLIST })
      .expect(404);
    await request(app.getHttpServer())
      .post(`/api/v1/library/books/${otherBook.body.bookId}/readings`)
      .set(bearer())
      .send({ kind: 'read' })
      .expect(404);
    await request(app.getHttpServer())
      .post(`/api/v1/library/books/${otherBook.body.bookId}/undo`)
      .set(bearer())
      .send({ undo: { kind: 'restore_shelf', shelf: Shelf.TO_READ } })
      .expect(404);

    const moved = await request(app.getHttpServer())
      .put(`/api/v1/library/books/${bookId}/shelf`)
      .set(bearer())
      .send({ shelf: Shelf.WISHLIST })
      .expect(200);
    expect(moved.body).toEqual({
      bookId,
      displayedShelf: DisplayedShelf.WISHLIST,
      undo: { kind: 'restore_shelf', shelf: Shelf.TO_READ },
    });

    const invalidKind = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({ kind: 'reread', startedOn: '2026-12-01' })
      .expect(400);
    expect(invalidKind.body.message).toEqual([
      LibraryErrors.ADD_CHOICE_INVALID,
    ]);

    const beforeCount = publishedFinished.length;
    const markedRead = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({ kind: 'read', finishedOn: '2026-12-01' })
      .expect(201);
    expect(markedRead.body).toEqual({
      bookId,
      displayedShelf: DisplayedShelf.FINISHED,
      undo: {
        kind: 'remove_reading',
        readingId: expect.any(String),
        shelf: Shelf.WISHLIST,
      },
    });

    const newEvents = publishedFinished.slice(beforeCount);
    expect(
      newEvents.filter((event) => event.payload.workId === work.workId),
    ).toHaveLength(1);
  });

  test('Swagger exposes the four transition routes under the library tag', () => {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().addBearerAuth().build(),
    );

    const transitionOperations = Object.entries(document.paths).flatMap(
      ([path, item]) =>
        (['put', 'post'] as const)
          .filter((method) => {
            const op = item[method];
            return op !== undefined && op.tags?.includes('library');
          })
          .map((method) => `${method.toUpperCase()} ${path}`),
    );

    expect(transitionOperations).toEqual(
      expect.arrayContaining([
        'PUT /api/v1/library/books/{bookId}/shelf',
        'POST /api/v1/library/books/{bookId}/readings',
        'POST /api/v1/library/books/{bookId}/undo',
        'PUT /api/v1/library/readings/{readingId}/status',
      ]),
    );
  });

  test('progress history: update → finish → undo appends three entries; edit with progress appends edit; non-progress edit appends nothing', async () => {
    const work = await seedWork(app, account.token, { defaultPageCount: 300 });
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({
        workId: work.workId,
        editionId: work.defaultEditionId,
        choice: 'reading',
        startedOn: '2026-11-01',
      })
      .expect(201);
    const bookId = String(added.body.bookId);
    const reading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: bookId },
    });

    // Starting a reading without progress records nothing
    expect(
      await prisma.client.readingProgressEntry.count({
        where: { readingId: reading.id },
      }),
    ).toBe(0);

    // 1. Update progress with explicit X-Time-Zone
    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/progress`)
      .set({ ...bearer(), 'X-Time-Zone': 'Asia/Tokyo' })
      .send({ kind: 'page', value: 120 })
      .expect(200);

    // 2. Finish reading -> records finish entry (300 pages) and returns undo
    const finished = await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/status`)
      .set({ ...bearer(), 'X-Time-Zone': 'America/Sao_Paulo' })
      .send({ status: ReadingStatus.FINISHED, finishedOn: '2026-12-07' })
      .expect(200);

    // 3. Undo finish -> restores page 120 and appends undo entry (does not delete finish entry)
    await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/undo`)
      .set({ ...bearer(), 'X-Time-Zone': 'Invalid/Zone' })
      .send({ undo: finished.body.undo })
      .expect(200);

    // 4. PATCH reading without progress (only startedOn) -> appends nothing
    await request(app.getHttpServer())
      .patch(`/api/v1/library/readings/${reading.id}`)
      .set(bearer())
      .send({ startedOn: '2026-11-02' })
      .expect(200);

    // 5. PATCH reading with new progress -> appends edit entry
    await request(app.getHttpServer())
      .patch(`/api/v1/library/readings/${reading.id}`)
      .set({ ...bearer(), 'X-Time-Zone': 'UTC' })
      .send({ progress: { kind: 'page', value: 140 } })
      .expect(200);

    const entries = await prisma.client.readingProgressEntry.findMany({
      where: { readingId: reading.id },
      orderBy: { recordedAt: 'asc' },
    });

    expect(entries).toHaveLength(4);
    expect(
      entries.map((entry) => ({
        accountId: entry.accountId,
        progressKind: entry.progressKind,
        progressValue: entry.progressValue,
        totalPages: entry.totalPages,
        source: entry.source,
      })),
    ).toEqual([
      {
        accountId: account.id,
        progressKind: 'page',
        progressValue: 120,
        totalPages: 300,
        source: ReadingProgressSource.UPDATE,
      },
      {
        accountId: account.id,
        progressKind: 'page',
        progressValue: 300,
        totalPages: 300,
        source: ReadingProgressSource.FINISH,
      },
      {
        accountId: account.id,
        progressKind: 'page',
        progressValue: 120,
        totalPages: 300,
        source: ReadingProgressSource.UNDO,
      },
      {
        accountId: account.id,
        progressKind: 'page',
        progressValue: 140,
        totalPages: 300,
        source: ReadingProgressSource.EDIT,
      },
    ]);

    expect(entries[0]!.localDate.toISOString().slice(0, 10)).toBe(
      TimeZone.create('Asia/Tokyo').localDateOf(entries[0]!.recordedAt),
    );
    expect(entries[1]!.localDate.toISOString().slice(0, 10)).toBe(
      TimeZone.create('America/Sao_Paulo').localDateOf(entries[1]!.recordedAt),
    );
    // Invalid header fell back to America/Sao_Paulo
    expect(entries[2]!.localDate.toISOString().slice(0, 10)).toBe(
      TimeZone.create('America/Sao_Paulo').localDateOf(entries[2]!.recordedAt),
    );
    expect(entries[3]!.localDate.toISOString().slice(0, 10)).toBe(
      TimeZone.create('UTC').localDateOf(entries[3]!.recordedAt),
    );
  });
});
