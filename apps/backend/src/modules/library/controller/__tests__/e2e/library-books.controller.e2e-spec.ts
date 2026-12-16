import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  DisplayedShelf,
  LIBRARY_BOOKS_PAGE_SIZE,
  LIBRARY_READING_FINISHED_EVENT,
  LibraryErrors,
  type LibraryReadingFinishedEvent,
  OWNERSHIP_MAX_WORK_IDS,
  ReadingStatus,
} from '@literaclubs/library';
import {
  FinishedReadingsCountPrisma,
  LibraryModule,
  OwnedWorksPrisma,
} from '../../../index';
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
describe('LibraryBooksController (e2e)', () => {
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
    account = await createTestAccount(app, `library-${randomUUID()}`);
    otherAccount = await createTestAccount(
      app,
      `library-other-${randomUUID()}`,
    );
  });

  afterAll(async () => {
    await cleanupLibrary(prisma, [account.id, otherAccount.id]);
    await app.close();
  });

  test('without a token answers 401 on every route', async () => {
    const server = app.getHttpServer();
    await request(server).get('/api/v1/library').expect(401);
    await request(server).get('/api/v1/library/books').expect(401);
    await request(server)
      .post('/api/v1/library/books')
      .send({ workId: randomUUID(), choice: 'to_read' })
      .expect(401);
    await request(server)
      .delete(`/api/v1/library/books/${randomUUID()}`)
      .expect(401);
    await request(server)
      .get(`/api/v1/library/works/ownership?workIds=${randomUUID()}`)
      .expect(401);
    await request(server)
      .get(`/api/v1/library/works/${randomUUID()}/shelf-status`)
      .expect(401);
  });

  test('shelf status: 204 when never added, null reading on a shelf, latest reading, never another person’s book, 400 on a bad id', async () => {
    const work = await seedWork(app, account.token, { defaultPageCount: 200 });
    const status = (workId: string, token = account.token) =>
      request(app.getHttpServer())
        .get(`/api/v1/library/works/${workId}/shelf-status`)
        .set(bearer(token));

    await status(work.workId).expect(204);

    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'to_read' })
      .expect(201);
    const onShelf = await status(work.workId).expect(200);
    expect(onShelf.body).toEqual({
      bookId: added.body.bookId,
      displayedShelf: DisplayedShelf.TO_READ,
      reading: null,
    });

    await status(work.workId, otherAccount.token).expect(204);

    await request(app.getHttpServer())
      .post(`/api/v1/library/books/${added.body.bookId}/readings`)
      .set(bearer())
      .send({ kind: 'start', startedOn: '2026-11-01' })
      .expect(201);
    const reading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: added.body.bookId },
    });
    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/progress`)
      .set(bearer())
      .send({ kind: 'page', value: 50 })
      .expect(200);

    const reading50 = await status(work.workId).expect(200);
    expect(reading50.body).toEqual({
      bookId: added.body.bookId,
      displayedShelf: DisplayedShelf.READING,
      reading: {
        status: ReadingStatus.READING,
        progressPercent: 25,
        updatedAt: expect.any(String),
      },
    });

    const invalid = await status('not-a-uuid').expect(400);
    expect(invalid.body.message).toEqual(['INVALID_ID']);
  });

  test('adds to A ler and lists it in the sample with catalog summary', async () => {
    const work = await seedWork(app, account.token, {
      coverUrl: 'https://covers.example/a-ler.jpg',
    });

    const created = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'to_read' })
      .expect(201);

    expect(created.body).toEqual({
      bookId: expect.any(String),
      displayedShelf: DisplayedShelf.TO_READ,
      undo: null,
    });

    const shelves = await request(app.getHttpServer())
      .get('/api/v1/library')
      .set(bearer())
      .expect(200);

    expect(shelves.body.year).toBe(new Date().getUTCFullYear());
    expect(shelves.body.counts.to_read).toBeGreaterThanOrEqual(1);
    expect(shelves.body.toReadSample).toEqual(
      expect.arrayContaining([
        {
          bookId: created.body.bookId,
          workId: work.workId,
          title: work.title,
          authors: work.authors,
          coverUrl: 'https://covers.example/a-ler.jpg',
          displayedShelf: DisplayedShelf.TO_READ,
        },
      ]),
    );
  });

  test('adds reading with second edition, wishlist, and read twice with events', async () => {
    const readingWork = await seedWork(app, account.token, {
      defaultPageCount: 200,
      secondPageCount: 410,
    });
    const finishedWork = await seedWork(app, account.token, {
      defaultPageCount: 180,
    });
    const year = new Date().getUTCFullYear();
    const finishedDate = `${year}-01-10`;
    const beforeCount = publishedFinished.length;

    const readingAdded = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({
        workId: readingWork.workId,
        editionId: readingWork.secondEditionId,
        choice: 'reading',
        startedOn: `${year}-01-05`,
      })
      .expect(201);

    const finishedAdded = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({
        workId: finishedWork.workId,
        choice: 'read',
        finishedOn: finishedDate,
        readMoreThanOnce: true,
      })
      .expect(201);

    expect(readingAdded.body.displayedShelf).toBe(DisplayedShelf.READING);
    expect(finishedAdded.body.displayedShelf).toBe(DisplayedShelf.FINISHED);

    const shelves = await request(app.getHttpServer())
      .get('/api/v1/library')
      .set(bearer())
      .expect(200);

    expect(shelves.body.reading).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          bookId: readingAdded.body.bookId,
          workId: readingWork.workId,
          displayedShelf: DisplayedShelf.READING,
          reading: expect.objectContaining({
            number: 1,
            totalPages: 410,
            startedOn: `${year}-01-05`,
          }),
        }),
      ]),
    );
    expect(shelves.body.recentFinished).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          bookId: finishedAdded.body.bookId,
          workId: finishedWork.workId,
          displayedShelf: DisplayedShelf.FINISHED,
          finishedOn: finishedDate,
        }),
      ]),
    );
    expect(shelves.body.finishedThisYear).toBeGreaterThanOrEqual(1);

    const newEvents = publishedFinished.slice(beforeCount);
    expect(
      newEvents.filter((event) => event.payload.workId === finishedWork.workId),
    ).toHaveLength(2);
  });

  test('adds the same work twice: 409 with the bookId; another account can add it', async () => {
    const work = await seedWork(app, account.token);
    const body = { workId: work.workId, choice: 'wishlist' };

    const first = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send(body)
      .expect(201);

    const second = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send(body);

    expect(second.status).toBe(409);
    expect(second.body).toMatchObject({
      message: [LibraryErrors.BOOK_ALREADY_IN_LIBRARY],
      details: [{ bookId: first.body.bookId }],
    });

    const otherUserAdd = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer(otherAccount.token))
      .send(body)
      .expect(201);

    expect(otherUserAdd.body.bookId).not.toBe(first.body.bookId);
  });

  test('invalid add payloads answer 404 or 400 with the domain code', async () => {
    const work = await seedWork(app, account.token);
    const otherWork = await seedWork(app, account.token);

    const missingWork = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: randomUUID(), choice: 'to_read' })
      .expect(404);
    expect(missingWork.body.message).toEqual([LibraryErrors.WORK_NOT_FOUND]);

    const wrongEdition = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({
        workId: work.workId,
        editionId: otherWork.defaultEditionId,
        choice: 'to_read',
      })
      .expect(400);
    expect(wrongEdition.body.message).toEqual([
      LibraryErrors.EDITION_NOT_OF_WORK,
    ]);

    const missingStart = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'reading' })
      .expect(400);
    expect(missingStart.body.message).toEqual([
      LibraryErrors.READING_START_REQUIRED,
    ]);
  });

  test("removing own book answers 204; removing another account's book answers 404 and keeps it", async () => {
    const ownWork = await seedWork(app, account.token);
    const otherWork = await seedWork(app, otherAccount.token);

    const ownBook = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: ownWork.workId, choice: 'to_read' })
      .expect(201);

    const otherBook = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer(otherAccount.token))
      .send({ workId: otherWork.workId, choice: 'to_read' })
      .expect(201);

    const forbiddenAttempt = await request(app.getHttpServer())
      .delete(`/api/v1/library/books/${otherBook.body.bookId}`)
      .set(bearer())
      .expect(404);
    expect(forbiddenAttempt.body.message).toEqual([
      LibraryErrors.BOOK_NOT_FOUND,
    ]);

    expect(
      await prisma.client.libraryItem.findUnique({
        where: { id: otherBook.body.bookId },
      }),
    ).not.toBeNull();

    await request(app.getHttpServer())
      .delete(`/api/v1/library/books/${ownBook.body.bookId}`)
      .set(bearer())
      .expect(204);

    expect(
      await prisma.client.libraryItem.findUnique({
        where: { id: ownBook.body.bookId },
      }),
    ).toBeNull();

    const secondDelete = await request(app.getHttpServer())
      .delete(`/api/v1/library/books/${ownBook.body.bookId}`)
      .set(bearer())
      .expect(404);
    expect(secondDelete.body.message).toEqual([LibraryErrors.BOOK_NOT_FOUND]);

    const invalidDelete = await request(app.getHttpServer())
      .delete('/api/v1/library/books/not-a-uuid')
      .set(bearer())
      .expect(400);
    expect(invalidDelete.body.message).toEqual(['INVALID_ID']);
  });

  test('ownership marks only the caller’s books and validates workIds query', async () => {
    const ownedToRead = await seedWork(app, account.token);
    const ownedFinished = await seedWork(app, account.token);
    const otherOnly = await seedWork(app, otherAccount.token);
    const unowned = randomUUID();

    const toReadRes = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: ownedToRead.workId, choice: 'to_read' })
      .expect(201);

    const finishedRes = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: ownedFinished.workId, choice: 'read' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer(otherAccount.token))
      .send({ workId: otherOnly.workId, choice: 'to_read' })
      .expect(201);

    const query = ` ${ownedToRead.workId} , ${ownedFinished.workId} , ${ownedToRead.workId} , ${otherOnly.workId} , ${unowned} `;
    const ownership = await request(app.getHttpServer())
      .get('/api/v1/library/works/ownership')
      .query({ workIds: query })
      .set(bearer())
      .expect(200);

    expect(ownership.body).toHaveLength(2);
    expect(ownership.body).toEqual(
      expect.arrayContaining([
        {
          workId: ownedToRead.workId,
          bookId: toReadRes.body.bookId,
          displayedShelf: DisplayedShelf.TO_READ,
          hasFinishedReading: false,
        },
        {
          workId: ownedFinished.workId,
          bookId: finishedRes.body.bookId,
          displayedShelf: DisplayedShelf.FINISHED,
          hasFinishedReading: true,
        },
      ]),
    );

    const emptyRes = await request(app.getHttpServer())
      .get('/api/v1/library/works/ownership')
      .set(bearer())
      .expect(200);
    expect(emptyRes.body).toEqual([]);

    const invalidRes = await request(app.getHttpServer())
      .get('/api/v1/library/works/ownership?workIds=not-a-uuid')
      .set(bearer())
      .expect(400);
    expect(invalidRes.body.message).toEqual(['INVALID_ID']);

    const tooManyIds = Array.from({ length: OWNERSHIP_MAX_WORK_IDS + 1 }, () =>
      randomUUID(),
    ).join(',');
    const tooManyRes = await request(app.getHttpServer())
      .get('/api/v1/library/works/ownership')
      .query({ workIds: tooManyIds })
      .set(bearer())
      .expect(400);
    expect(tooManyRes.body.message).toEqual([
      LibraryErrors.OWNERSHIP_TOO_MANY_WORKS,
    ]);
  });

  test('GET /library/books paginates, filters by shelf and year (rereads twice), includes paused reading, and validates params', async () => {
    const pagedAccount = await createTestAccount(
      app,
      `library-books-${randomUUID()}`,
    );
    try {
      const server = app.getHttpServer();
      const auth = bearer(pagedAccount.token);

      // Invalid query params answer 400 with stable codes (never 500)
      const invalidShelf = await request(server)
        .get('/api/v1/library/books?shelf=unknown')
        .set(auth)
        .expect(400);
      expect(invalidShelf.body.message).toEqual([LibraryErrors.SHELF_INVALID]);

      for (const badYear of ['abc', '0', '-1', '10000', '2026-01']) {
        const res = await request(server)
          .get(`/api/v1/library/books?year=${badYear}`)
          .set(auth)
          .expect(400);
        expect(res.body.message).toEqual(['INVALID_PARTIAL_DATE']);
      }

      for (const badPage of ['0', '-1', 'abc', '1.5']) {
        const res = await request(server)
          .get(`/api/v1/library/books?page=${badPage}`)
          .set(auth)
          .expect(400);
        expect(res.body.message).toEqual(['INVALID_POSITIVE_INTEGER']);
      }

      // Empty query params default cleanly to unfiltered page 1
      const emptyParams = await request(server)
        .get('/api/v1/library/books?shelf=&year=&page=')
        .set(auth)
        .expect(200);
      expect(emptyParams.body).toEqual({
        items: [],
        page: 1,
        pageSize: LIBRARY_BOOKS_PAGE_SIZE,
        total: 0,
        counts: {
          reading: 0,
          paused: 0,
          to_read: 0,
          wishlist: 0,
          finished: 0,
          abandoned: 0,
        },
        years: [],
      });

      // Seed 25 books to exercise paging across LIBRARY_BOOKS_PAGE_SIZE (24)
      const works = [];
      for (let i = 0; i < LIBRARY_BOOKS_PAGE_SIZE + 1; i += 1) {
        works.push(
          await seedWork(app, pagedAccount.token, {
            title: `Livro Paginado ${String(i + 1).padStart(2, '0')}`,
          }),
        );
      }

      // Book 0: finished twice in 2026 (reread appears twice in ?year=2026)
      const rereadWork = works[0]!;
      const addedReread = await request(server)
        .post('/api/v1/library/books')
        .set(auth)
        .send({
          workId: rereadWork.workId,
          choice: 'read',
          finishedOn: '2026-02-10',
        })
        .expect(201);
      await request(server)
        .post(`/api/v1/library/books/${addedReread.body.bookId}/readings`)
        .set(auth)
        .send({ kind: 'read', finishedOn: '2026-09-20' })
        .expect(201);

      // Book 1: paused with progress (must carry open reading details)
      const pausedWork = works[1]!;
      const addedPaused = await request(server)
        .post('/api/v1/library/books')
        .set(auth)
        .send({
          workId: pausedWork.workId,
          choice: 'reading',
          startedOn: '2026-05-01',
        })
        .expect(201);
      const pausedReading = await prisma.client.reading.findFirstOrThrow({
        where: { libraryItemId: addedPaused.body.bookId },
      });
      await prisma.client.reading.update({
        where: { id: pausedReading.id },
        data: { progressKind: 'page', progressValue: 92 },
      });
      await request(server)
        .put(`/api/v1/library/readings/${pausedReading.id}/status`)
        .set(auth)
        .send({ status: ReadingStatus.PAUSED })
        .expect(200);

      // Book 2: finished in 2024
      await request(server)
        .post('/api/v1/library/books')
        .set(auth)
        .send({
          workId: works[2]!.workId,
          choice: 'read',
          finishedOn: '2024-06',
        })
        .expect(201);

      // Remaining 22 books on to_read
      for (const work of works.slice(3)) {
        await request(server)
          .post('/api/v1/library/books')
          .set(auth)
          .send({ workId: work.workId, choice: 'to_read' })
          .expect(201);
      }

      const page1 = await request(server)
        .get('/api/v1/library/books')
        .set(auth)
        .expect(200);
      expect(page1.body.page).toBe(1);
      expect(page1.body.pageSize).toBe(LIBRARY_BOOKS_PAGE_SIZE);
      expect(page1.body.total).toBe(LIBRARY_BOOKS_PAGE_SIZE + 1);
      expect(page1.body.items).toHaveLength(LIBRARY_BOOKS_PAGE_SIZE);
      expect(page1.body.years).toEqual([2026, 2024]);
      expect(page1.body.counts).toEqual({
        reading: 0,
        paused: 1,
        to_read: 22,
        wishlist: 0,
        finished: 2,
        abandoned: 0,
      });
      expect(page1.body.finishedInYear).toBeUndefined();

      const page2 = await request(server)
        .get('/api/v1/library/books?page=2')
        .set(auth)
        .expect(200);
      expect(page2.body.page).toBe(2);
      expect(page2.body.items).toHaveLength(1);
      expect(page2.body.items[0]?.bookId).toBe(addedReread.body.bookId);

      // Shelf filter returns paused card with reading details
      const pausedList = await request(server)
        .get('/api/v1/library/books?shelf=paused')
        .set(auth)
        .expect(200);
      expect(pausedList.body.total).toBe(1);
      expect(pausedList.body.items).toEqual([
        {
          bookId: addedPaused.body.bookId,
          workId: pausedWork.workId,
          title: pausedWork.title,
          authors: pausedWork.authors,
          displayedShelf: DisplayedShelf.PAUSED,
          openReadingId: pausedReading.id,
          reading: {
            readingId: pausedReading.id,
            number: 1,
            progress: { kind: 'page', value: 92 },
            totalPages: pausedWork.defaultEditionId ? 240 : undefined,
            startedOn: '2026-05-01',
            statusChangedAt: expect.any(String),
          },
        },
      ]);

      // Year filter shows the reread book twice, ordered newest first, and matches FinishedReadingsCountPrisma
      const expectedCount2026 = (
        await app
          .get(FinishedReadingsCountPrisma)
          .execute(pagedAccount.id, 2026)
      ).instance;
      const yearList = await request(server)
        .get('/api/v1/library/books?year=2026')
        .set(auth)
        .expect(200);
      expect(yearList.body.total).toBe(expectedCount2026);
      expect(yearList.body.finishedInYear).toBe(expectedCount2026);
      expect(yearList.body.items).toHaveLength(2);
      expect(
        yearList.body.items.map(
          (item: { finishedOn?: string; reading?: { number: number } }) => [
            item.finishedOn,
            item.reading?.number,
          ],
        ),
      ).toEqual([
        ['2026-09-20', 2],
        ['2026-02-10', 1],
      ]);
    } finally {
      await cleanupLibrary(prisma, [pagedAccount.id]);
    }
  });

  test('Swagger lists all library routes under the library tag and exports module contracts', () => {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().addBearerAuth().build(),
    );

    const libraryOperations = Object.entries(document.paths).flatMap(
      ([path, item]) =>
        (['get', 'post', 'put', 'patch', 'delete'] as const)
          .filter((method) => {
            const op = item[method];
            return op !== undefined && op.tags?.includes('library');
          })
          .map((method) => `${method.toUpperCase()} ${path}`),
    );

    expect(libraryOperations.sort()).toEqual([
      'DELETE /api/v1/library/books/{bookId}',
      'DELETE /api/v1/library/quotes/{quoteId}',
      'DELETE /api/v1/library/readings/{readingId}',
      'GET /api/v1/library',
      'GET /api/v1/library/books',
      'GET /api/v1/library/books/{bookId}',
      'GET /api/v1/library/works/ownership',
      'GET /api/v1/library/works/{workId}/shelf-status',
      'PATCH /api/v1/library/quotes/{quoteId}',
      'PATCH /api/v1/library/readings/{readingId}',
      'POST /api/v1/library/books',
      'POST /api/v1/library/books/{bookId}/quotes',
      'POST /api/v1/library/books/{bookId}/readings',
      'POST /api/v1/library/books/{bookId}/undo',
      'POST /api/v1/library/quotes/{quoteId}/restore',
      'PUT /api/v1/library/books/{bookId}/shelf',
      'PUT /api/v1/library/readings/{readingId}/notes',
      'PUT /api/v1/library/readings/{readingId}/progress',
      'PUT /api/v1/library/readings/{readingId}/rating',
      'PUT /api/v1/library/readings/{readingId}/status',
    ]);

    const schemas = document.components?.schemas ?? {};
    expect(schemas).toHaveProperty('LibraryShelvesResponse');
    expect(schemas).toHaveProperty('LibraryBooksResponse');
    expect(schemas).toHaveProperty('BookPageResponse');
    expect(schemas).toHaveProperty('BookPageReadingResponse');
    expect(schemas).toHaveProperty('BookPageSelectedReadingResponse');
    expect(schemas).toHaveProperty('BookPageQuoteResponse');
    expect(schemas).toHaveProperty('WorkSummaryResponse');
    expect(schemas).toHaveProperty('ShelfCountsResponse');
    expect(schemas).toHaveProperty('LibraryChangeResponse');
    expect(schemas).toHaveProperty('OwnedWorkResponse');
    expect(schemas).toHaveProperty('ShelfStatusResponse');
    expect(schemas).toHaveProperty('RestoreReadingUndoResponse');
    expect(schemas).toHaveProperty('RemoveReadingUndoResponse');
    expect(schemas).toHaveProperty('RestoreShelfUndoResponse');
    expect(app.get(LibraryModule)).toBeInstanceOf(LibraryModule);
    expect(app.get(OwnedWorksPrisma)).toBeInstanceOf(OwnedWorksPrisma);
    expect(app.get(FinishedReadingsCountPrisma)).toBeInstanceOf(
      FinishedReadingsCountPrisma,
    );
  });
});
