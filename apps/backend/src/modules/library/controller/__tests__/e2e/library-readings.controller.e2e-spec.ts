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
  NOTES_MAX_LENGTH,
  ReadingStatus,
  Shelf,
} from '@literaclubs/library';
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
describe('LibraryReadingsController (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let account: TestAccount;
  let otherAccount: TestAccount;
  const publishedFinished: LibraryReadingFinishedEvent[] = [];

  const bearer = (token = account.token) => ({
    Authorization: `Bearer ${token}`,
  });

  function futureDateIso(): string {
    const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    return future.toISOString().slice(0, 10);
  }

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
    account = await createTestAccount(app, `library-readings-${randomUUID()}`);
    otherAccount = await createTestAccount(
      app,
      `library-readings-other-${randomUUID()}`,
    );
  });

  afterAll(async () => {
    await cleanupLibrary(prisma, [account.id, otherAccount.id]);
    await app.close();
  });

  test('without a token answers 401 on every reading edit/delete route and book page route', async () => {
    const server = app.getHttpServer();
    await request(server)
      .get(`/api/v1/library/books/${randomUUID()}`)
      .expect(401);
    await request(server)
      .put(`/api/v1/library/readings/${randomUUID()}/progress`)
      .send({ kind: 'page', value: 10 })
      .expect(401);
    await request(server)
      .patch(`/api/v1/library/readings/${randomUUID()}`)
      .send({ totalPages: 200 })
      .expect(401);
    await request(server)
      .put(`/api/v1/library/readings/${randomUUID()}/notes`)
      .send({ notes: 'hello' })
      .expect(401);
    await request(server)
      .delete(`/api/v1/library/readings/${randomUUID()}`)
      .expect(401);
  });

  test('choosing an edition with fewer pages than the current page: 400 PROGRESS_PAGE_OVER_TOTAL, nothing saved', async () => {
    const work = await seedWork(app, account.token, {
      defaultPageCount: 350,
      secondPageCount: 180,
    });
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

    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/progress`)
      .set(bearer())
      .send({ kind: 'page', value: 240 })
      .expect(200);

    const patchRes = await request(app.getHttpServer())
      .patch(`/api/v1/library/readings/${reading.id}`)
      .set(bearer())
      .send({ editionId: work.secondEditionId })
      .expect(400);

    expect(patchRes.body.message).toEqual([
      LibraryErrors.PROGRESS_PAGE_OVER_TOTAL,
    ]);

    const storedItem = await prisma.client.libraryItem.findUniqueOrThrow({
      where: { id: bookId },
    });
    const storedReading = await prisma.client.reading.findUniqueOrThrow({
      where: { id: reading.id },
    });
    expect(storedItem.preferredEditionId).toBe(work.defaultEditionId);
    expect(storedReading.editionId).toBe(work.defaultEditionId);
    expect(storedReading.totalPages).toBe(350);
    expect(storedReading.progressKind).toBe('page');
    expect(storedReading.progressValue).toBe(240);
  });

  test('choosing another edition copies its pages and becomes the preferred edition', async () => {
    const work = await seedWork(app, account.token, {
      defaultPageCount: 220,
      secondPageCount: 410,
    });
    const otherWork = await seedWork(app, account.token, {
      defaultPageCount: 300,
    });
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({
        workId: work.workId,
        editionId: work.defaultEditionId,
        choice: 'reading',
        startedOn: '2026-10-01',
      })
      .expect(201);
    const bookId = String(added.body.bookId);
    const reading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: bookId },
    });

    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/progress`)
      .set(bearer())
      .send({ kind: 'page', value: 90 })
      .expect(200);

    const wrongWorkEdition = await request(app.getHttpServer())
      .patch(`/api/v1/library/readings/${reading.id}`)
      .set(bearer())
      .send({ editionId: otherWork.defaultEditionId })
      .expect(400);
    expect(wrongWorkEdition.body.message).toEqual([
      LibraryErrors.EDITION_NOT_OF_WORK,
    ]);

    const switched = await request(app.getHttpServer())
      .patch(`/api/v1/library/readings/${reading.id}`)
      .set(bearer())
      .send({ editionId: work.secondEditionId })
      .expect(200);
    expect(switched.body).toEqual({
      bookId,
      displayedShelf: DisplayedShelf.READING,
      undo: null,
    });

    const storedItem = await prisma.client.libraryItem.findUniqueOrThrow({
      where: { id: bookId },
    });
    const storedReading = await prisma.client.reading.findUniqueOrThrow({
      where: { id: reading.id },
    });
    expect(storedItem.preferredEditionId).toBe(work.secondEditionId);
    expect(storedReading.editionId).toBe(work.secondEditionId);
    expect(storedReading.totalPages).toBe(410);
    expect(storedReading.progressValue).toBe(90);

    // Finish reading and start a reread: it inherits the updated preferred edition.
    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/status`)
      .set(bearer())
      .send({ status: ReadingStatus.FINISHED, finishedOn: '2026-10-20' })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({ kind: 'start', startedOn: '2026-11-15' })
      .expect(201);

    const reread = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: bookId, status: ReadingStatus.READING },
    });
    expect(reread.editionId).toBe(work.secondEditionId);
    expect(reread.totalPages).toBe(410);

    // Clearing editionId on the reading leaves libraryItem.preferredEditionId intact.
    await request(app.getHttpServer())
      .patch(`/api/v1/library/readings/${reread.id}`)
      .set(bearer())
      .send({ editionId: null })
      .expect(200);
    const clearedItem = await prisma.client.libraryItem.findUniqueOrThrow({
      where: { id: bookId },
    });
    const clearedReading = await prisma.client.reading.findUniqueOrThrow({
      where: { id: reread.id },
    });
    expect(clearedItem.preferredEditionId).toBe(work.secondEditionId);
    expect(clearedReading.editionId).toBeNull();

    // Choosing an edition without pageCount fails PROGRESS_PAGE_NEEDS_TOTAL when progress is in pages.
    const noPageEditionId = randomUUID();
    await prisma.client.edition.create({
      data: {
        id: noPageEditionId,
        workId: work.workId,
        title: `${work.title} (sem paginas)`,
        pageCount: null,
        format: 'physical',
        reviewStatus: 'unreviewed',
        sourceProvider: 'manual',
        createdBy: account.id,
      },
    });
    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reread.id}/progress`)
      .set(bearer())
      .send({ kind: 'page', value: 40 })
      .expect(200);
    const needsTotal = await request(app.getHttpServer())
      .patch(`/api/v1/library/readings/${reread.id}`)
      .set(bearer())
      .send({ editionId: noPageEditionId })
      .expect(400);
    expect(needsTotal.body.message).toEqual([
      LibraryErrors.PROGRESS_PAGE_NEEDS_TOTAL,
    ]);
    const stillReread = await prisma.client.reading.findUniqueOrThrow({
      where: { id: reread.id },
    });
    expect(stillReread.editionId).toBeNull();
    expect(stillReread.totalPages).toBe(410);

    // Lowering totalPages directly below current page fails PROGRESS_PAGE_OVER_TOTAL.
    const loweredTotal = await request(app.getHttpServer())
      .patch(`/api/v1/library/readings/${reread.id}`)
      .set(bearer())
      .send({ totalPages: 30 })
      .expect(400);
    expect(loweredTotal.body.message).toEqual([
      LibraryErrors.PROGRESS_PAGE_OVER_TOTAL,
    ]);
  });

  test('deleting the only reading sends the book to A ler; deleting one of two keeps remaining', async () => {
    const work = await seedWork(app, account.token);
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'reading', startedOn: '2026-11-01' })
      .expect(201);
    const bookId = String(added.body.bookId);
    const reading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: bookId },
    });

    const deleted = await request(app.getHttpServer())
      .delete(`/api/v1/library/readings/${reading.id}`)
      .set(bearer())
      .expect(200);

    expect(deleted.body).toEqual({
      bookId,
      displayedShelf: DisplayedShelf.TO_READ,
      undo: null,
    });

    const storedItem = await prisma.client.libraryItem.findUniqueOrThrow({
      where: { id: bookId },
      include: { readings: true },
    });
    expect(storedItem.shelf).toBe(Shelf.TO_READ);
    expect(storedItem.readings).toHaveLength(0);

    // Add two readings (finished + open), then delete the open reading -> displayedShelf returns to finished.
    await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({ kind: 'read', finishedOn: '2026-10-15' })
      .expect(201);
    const secondStart = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({ kind: 'start', startedOn: '2026-11-01' })
      .expect(201);

    const openReadingId = String(secondStart.body.undo.readingId);
    const deletedSecond = await request(app.getHttpServer())
      .delete(`/api/v1/library/readings/${openReadingId}`)
      .set(bearer())
      .expect(200);
    expect(deletedSecond.body).toEqual({
      bookId,
      displayedShelf: DisplayedShelf.FINISHED,
      undo: null,
    });
  });

  test('a past reading with month precision keeps the shelf and emits library.reading_finished', async () => {
    const work = await seedWork(app, account.token);
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'to_read' })
      .expect(201);
    const bookId = String(added.body.bookId);

    const beforeCount = publishedFinished.length;
    const pastRes = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({ kind: 'past', finishedOn: '2019-05' })
      .expect(201);

    expect(pastRes.body).toEqual({
      bookId,
      displayedShelf: DisplayedShelf.TO_READ,
      undo: null,
    });

    const storedItem = await prisma.client.libraryItem.findUniqueOrThrow({
      where: { id: bookId },
      include: { readings: true },
    });
    expect(storedItem.shelf).toBe(Shelf.TO_READ);
    expect(storedItem.readings).toHaveLength(1);
    expect(storedItem.readings[0]!.status).toBe(ReadingStatus.FINISHED);
    expect(storedItem.readings[0]!.finishedOnPrecision).toBe('month');

    const newEvents = publishedFinished.slice(beforeCount);
    expect(
      newEvents.filter((event) => event.payload.workId === work.workId),
    ).toEqual([
      {
        name: LIBRARY_READING_FINISHED_EVENT,
        occurredAt: expect.any(Date),
        payload: {
          accountId: account.id,
          workId: work.workId,
          readingId: storedItem.readings[0]!.id,
          finishedOn: '2019-05',
        },
      },
    ]);

    // Validates startedOn without finishedOn and out-of-order dates on past readings, plus undated past reading.
    const missingFinish = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({ kind: 'past', startedOn: '2018-04-01' })
      .expect(400);
    expect(missingFinish.body.message).toEqual([
      LibraryErrors.READING_FINISH_DATE_REQUIRED,
    ]);

    const outOfOrder = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({
        kind: 'past',
        startedOn: '2018-04-15',
        finishedOn: '2018-04-01',
      })
      .expect(400);
    expect(outOfOrder.body.message).toEqual([
      LibraryErrors.READING_DATES_OUT_OF_ORDER,
    ]);

    const undatedPast = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({ kind: 'past' })
      .expect(201);
    expect(undatedPast.body).toEqual({
      bookId,
      displayedShelf: DisplayedShelf.TO_READ,
      undo: null,
    });
  });

  test('a date in the future: 400 READING_DATE_IN_FUTURE on PATCH and past reading', async () => {
    const work = await seedWork(app, account.token);
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'reading', startedOn: '2026-11-01' })
      .expect(201);
    const bookId = String(added.body.bookId);
    const reading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: bookId },
    });

    const future = futureDateIso();

    const patchFuture = await request(app.getHttpServer())
      .patch(`/api/v1/library/readings/${reading.id}`)
      .set(bearer())
      .send({ startedOn: future })
      .expect(400);
    expect(patchFuture.body.message).toEqual([
      LibraryErrors.READING_DATE_IN_FUTURE,
    ]);

    const pastFuture = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({ kind: 'past', finishedOn: future })
      .expect(400);
    expect(pastFuture.body.message).toEqual([
      LibraryErrors.READING_DATE_IN_FUTURE,
    ]);
  });

  test('updates notes (204), validates limits/progress, and enforces ownership (404) on every reading route', async () => {
    const ownWork = await seedWork(app, account.token, {
      defaultPageCount: 250,
    });
    const otherWork = await seedWork(app, otherAccount.token, {
      defaultPageCount: 300,
    });

    const ownBook = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({
        workId: ownWork.workId,
        choice: 'reading',
        startedOn: '2026-11-01',
      })
      .expect(201);
    const ownReading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: ownBook.body.bookId },
    });

    const otherBook = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer(otherAccount.token))
      .send({
        workId: otherWork.workId,
        choice: 'reading',
        startedOn: '2026-11-01',
      })
      .expect(201);
    const otherReading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: otherBook.body.bookId },
    });

    // Notes save (204), clear (204), and validate max length (400)
    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${ownReading.id}/notes`)
      .set(bearer())
      .send({ notes: '  Great pacing in part II  ' })
      .expect(204);

    let stored = await prisma.client.reading.findUniqueOrThrow({
      where: { id: ownReading.id },
    });
    expect(stored.notes).toBe('Great pacing in part II');

    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${ownReading.id}/notes`)
      .set(bearer())
      .send({ notes: null })
      .expect(204);

    stored = await prisma.client.reading.findUniqueOrThrow({
      where: { id: ownReading.id },
    });
    expect(stored.notes).toBeNull();

    const tooLongNotes = await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${ownReading.id}/notes`)
      .set(bearer())
      .send({ notes: 'x'.repeat(NOTES_MAX_LENGTH + 1) })
      .expect(400);
    expect(tooLongNotes.body.message).toEqual([LibraryErrors.NOTES_TOO_LONG]);

    // Progress validation
    const overProgress = await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${ownReading.id}/progress`)
      .set(bearer())
      .send({ kind: 'page', value: 251 })
      .expect(400);
    expect(overProgress.body.message).toEqual([
      LibraryErrors.PROGRESS_PAGE_OVER_TOTAL,
    ]);

    // Cross-account ownership checks (404 READING_NOT_FOUND / BOOK_NOT_FOUND)
    for (const req of [
      request(app.getHttpServer())
        .put(`/api/v1/library/readings/${otherReading.id}/progress`)
        .set(bearer())
        .send({ kind: 'percent', value: 50 }),
      request(app.getHttpServer())
        .patch(`/api/v1/library/readings/${otherReading.id}`)
        .set(bearer())
        .send({ totalPages: 120 }),
      request(app.getHttpServer())
        .put(`/api/v1/library/readings/${otherReading.id}/notes`)
        .set(bearer())
        .send({ notes: 'Forbidden' }),
      request(app.getHttpServer())
        .delete(`/api/v1/library/readings/${otherReading.id}`)
        .set(bearer()),
    ]) {
      const res = await req.expect(404);
      expect(res.body.message).toEqual([LibraryErrors.READING_NOT_FOUND]);
    }

    const otherPast = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${otherBook.body.bookId}/readings`)
      .set(bearer())
      .send({ kind: 'past', finishedOn: '2020-01' })
      .expect(404);
    expect(otherPast.body.message).toEqual([LibraryErrors.BOOK_NOT_FOUND]);

    // Verify other account's reading is untouched
    const otherStored = await prisma.client.reading.findUniqueOrThrow({
      where: { id: otherReading.id },
    });
    expect(otherStored.totalPages).toBe(300);
    expect(otherStored.notes).toBeNull();
  });

  test('Swagger exposes the reading edit, progress, notes, and delete routes under the library tag', () => {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().addBearerAuth().build(),
    );

    const operations = Object.entries(document.paths).flatMap(([path, item]) =>
      (['put', 'patch', 'delete'] as const)
        .filter((method) => {
          const op = item[method];
          return op !== undefined && op.tags?.includes('library');
        })
        .map((method) => `${method.toUpperCase()} ${path}`),
    );

    expect(operations).toEqual(
      expect.arrayContaining([
        'PUT /api/v1/library/readings/{readingId}/progress',
        'PATCH /api/v1/library/readings/{readingId}',
        'PUT /api/v1/library/readings/{readingId}/notes',
        'DELETE /api/v1/library/readings/{readingId}',
      ]),
    );
  });

  test('GET /library/books/:bookId: default selection, ?reading=1, ?reading=9 -> 400, other account -> 404, numbering matches orderedReadings', async () => {
    const work = await seedWork(app, account.token, {
      defaultPageCount: 250,
      secondPageCount: 320,
      coverUrl: 'https://covers.example/book-page.jpg',
    });

    // Add book as finished (creates undated #1)
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({
        workId: work.workId,
        editionId: work.defaultEditionId,
        choice: 'read',
      })
      .expect(201);
    const bookId = String(added.body.bookId);

    // Add a dated past reading (#2) and start an open reading (#3) with second edition and notes
    await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({ kind: 'past', startedOn: '2024-02-01', finishedOn: '2024-02-15' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/readings`)
      .set(bearer())
      .send({
        kind: 'start',
        startedOn: '2026-11-01',
        editionId: work.secondEditionId,
      })
      .expect(201);

    const readingsInDb = await prisma.client.reading.findMany({
      where: { libraryItemId: bookId },
    });
    const undatedReading = readingsInDb.find(
      (r) => r.startedOn === null && r.finishedOn === null,
    )!;
    const pastReading = readingsInDb.find(
      (r) => r.status === ReadingStatus.FINISHED && r.finishedOn !== null,
    )!;
    const openReading = readingsInDb.find(
      (r) => r.status === ReadingStatus.READING,
    )!;

    // Save notes on #1 and #3 to confirm only selected carries notes
    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${undatedReading.id}/notes`)
      .set(bearer())
      .send({ notes: 'Notes for reading 1' })
      .expect(204);
    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${openReading.id}/notes`)
      .set(bearer())
      .send({ notes: 'Notes for reading 3' })
      .expect(204);

    // Default selection picks the open reading (#3)
    const defaultPage = await request(app.getHttpServer())
      .get(`/api/v1/library/books/${bookId}`)
      .set(bearer())
      .expect(200);

    expect(defaultPage.body).toEqual({
      bookId,
      work: {
        workId: work.workId,
        title: work.title,
        authors: work.authors,
        unreviewed: true,
        defaultEdition: {
          editionId: work.defaultEditionId,
          coverUrl: 'https://covers.example/book-page.jpg',
          pageCount: 250,
        },
      },
      displayedShelf: DisplayedShelf.READING,
      preferredEditionId: work.defaultEditionId,
      rereadCount: 1,
      readings: [
        {
          readingId: undatedReading.id,
          number: 1,
          status: ReadingStatus.FINISHED,
          editionId: work.defaultEditionId,
          totalPages: 250,
          progress: { kind: 'page', value: 250 },
          ratingVisibility: 'private',
          isUndated: true,
        },
        {
          readingId: pastReading.id,
          number: 2,
          status: ReadingStatus.FINISHED,
          startedOn: '2024-02-01',
          finishedOn: '2024-02-15',
          ratingVisibility: 'private',
          isUndated: false,
        },
        {
          readingId: openReading.id,
          number: 3,
          status: ReadingStatus.READING,
          editionId: work.secondEditionId,
          totalPages: 320,
          startedOn: '2026-11-01',
          ratingVisibility: 'private',
          isUndated: false,
        },
      ],
      selected: {
        readingId: openReading.id,
        number: 3,
        status: ReadingStatus.READING,
        editionId: work.secondEditionId,
        totalPages: 320,
        startedOn: '2026-11-01',
        ratingVisibility: 'private',
        isUndated: false,
        notes: 'Notes for reading 3',
      },
      quotes: [],
    });

    // ?reading=1 selects the first reading and includes its notes
    const firstSelected = await request(app.getHttpServer())
      .get(`/api/v1/library/books/${bookId}?reading=1`)
      .set(bearer())
      .expect(200);
    expect(firstSelected.body.selected).toEqual({
      readingId: undatedReading.id,
      number: 1,
      status: ReadingStatus.FINISHED,
      editionId: work.defaultEditionId,
      totalPages: 250,
      progress: { kind: 'page', value: 250 },
      ratingVisibility: 'private',
      isUndated: true,
      notes: 'Notes for reading 1',
    });

    // Empty ?reading= falls back to default selection
    const emptyReadingParam = await request(app.getHttpServer())
      .get(`/api/v1/library/books/${bookId}?reading=`)
      .set(bearer())
      .expect(200);
    expect(emptyReadingParam.body.selected.readingId).toBe(openReading.id);

    // Out-of-range ?reading=9 and malformed ?reading= values -> 400 READING_NUMBER_INVALID
    for (const bad of ['9', '0', '-1', 'abc', '1.5']) {
      const invalidReading = await request(app.getHttpServer())
        .get(`/api/v1/library/books/${bookId}?reading=${bad}`)
        .set(bearer())
        .expect(400);
      expect(invalidReading.body.message).toEqual([
        LibraryErrors.READING_NUMBER_INVALID,
      ]);
    }

    // Another account's book -> 404 BOOK_NOT_FOUND
    const otherBookRes = await request(app.getHttpServer())
      .get(`/api/v1/library/books/${bookId}`)
      .set(bearer(otherAccount.token))
      .expect(404);
    expect(otherBookRes.body.message).toEqual([LibraryErrors.BOOK_NOT_FOUND]);

    const otherBookWithReadingRes = await request(app.getHttpServer())
      .get(`/api/v1/library/books/${bookId}?reading=9`)
      .set(bearer(otherAccount.token))
      .expect(404);
    expect(otherBookWithReadingRes.body.message).toEqual([
      LibraryErrors.BOOK_NOT_FOUND,
    ]);

    // Missing book -> 404 BOOK_NOT_FOUND; invalid bookId -> 400 INVALID_ID
    const missingBook = await request(app.getHttpServer())
      .get(`/api/v1/library/books/${randomUUID()}`)
      .set(bearer())
      .expect(404);
    expect(missingBook.body.message).toEqual([LibraryErrors.BOOK_NOT_FOUND]);

    const invalidBookId = await request(app.getHttpServer())
      .get('/api/v1/library/books/not-a-uuid')
      .set(bearer())
      .expect(400);
    expect(invalidBookId.body.message).toEqual(['INVALID_ID']);
  });
});
