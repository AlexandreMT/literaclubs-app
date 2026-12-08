import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
  LIBRARY_PUBLIC_RATING_SET_EVENT,
  LibraryErrors,
  type LibraryPublicQuoteSavedEvent,
  type LibraryPublicRatingSetEvent,
  QUOTE_TEXT_MAX_LENGTH,
  TOTAL_PAGES_MAX,
  Visibility,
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
describe('LibraryQuotesController & rating (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let account: TestAccount;
  let otherAccount: TestAccount;
  const publishedRatings: LibraryPublicRatingSetEvent[] = [];
  const publishedQuotes: LibraryPublicQuoteSavedEvent[] = [];

  const bearer = (token = account.token) => ({
    Authorization: `Bearer ${token}`,
  });

  beforeAll(async () => {
    app = await createLibraryE2eApp();
    prisma = app.get(PrismaService);
    const bus = app.get(InProcessEventBus);
    bus.subscribe<LibraryPublicRatingSetEvent>(
      LIBRARY_PUBLIC_RATING_SET_EVENT,
      {
        handle: (event) => {
          publishedRatings.push(event);
        },
      },
    );
    bus.subscribe<LibraryPublicQuoteSavedEvent>(
      LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
      {
        handle: (event) => {
          publishedQuotes.push(event);
        },
      },
    );
    account = await createTestAccount(app, `library-quotes-${randomUUID()}`);
    otherAccount = await createTestAccount(
      app,
      `library-quotes-other-${randomUUID()}`,
    );
  });

  afterAll(async () => {
    await cleanupLibrary(prisma, [account.id, otherAccount.id]);
    await app.close();
  });

  test('without a token answers 401 on rating and quote routes', async () => {
    const server = app.getHttpServer();
    await request(server)
      .put(`/api/v1/library/readings/${randomUUID()}/rating`)
      .send({ rating: 5, visibility: Visibility.PUBLIC })
      .expect(401);
    await request(server)
      .post(`/api/v1/library/books/${randomUUID()}/quotes`)
      .send({ text: 'Quote', page: 10, visibility: Visibility.PRIVATE })
      .expect(401);
    await request(server)
      .patch(`/api/v1/library/quotes/${randomUUID()}`)
      .send({ text: 'Edit' })
      .expect(401);
    await request(server)
      .delete(`/api/v1/library/quotes/${randomUUID()}`)
      .expect(401);
    await request(server)
      .post(`/api/v1/library/quotes/${randomUUID()}/restore`)
      .expect(401);
  });

  test('a public rating publishes library.public_rating_set; a private one does not', async () => {
    const work = await seedWork(app, account.token);
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'read' })
      .expect(201);
    const bookId = String(added.body.bookId);
    const reading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: bookId },
    });

    const beforeCount = publishedRatings.length;

    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/rating`)
      .set(bearer())
      .send({ rating: 4, visibility: Visibility.PRIVATE })
      .expect(204);

    expect(
      publishedRatings
        .slice(beforeCount)
        .filter((e) => e.payload.readingId === reading.id),
    ).toEqual([]);

    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/rating`)
      .set(bearer())
      .send({ rating: 5, visibility: Visibility.PUBLIC })
      .expect(204);

    expect(
      publishedRatings
        .slice(beforeCount)
        .filter((e) => e.payload.readingId === reading.id),
    ).toEqual([
      {
        name: LIBRARY_PUBLIC_RATING_SET_EVENT,
        occurredAt: expect.any(Date),
        payload: {
          accountId: account.id,
          workId: work.workId,
          readingId: reading.id,
          rating: 5,
        },
      },
    ]);

    const stored = await prisma.client.reading.findUniqueOrThrow({
      where: { id: reading.id },
    });
    expect(stored.rating).toBe(5);
    expect(stored.ratingVisibility).toBe(Visibility.PUBLIC);
  });

  test('rating null clears the rating', async () => {
    const work = await seedWork(app, account.token);
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'read' })
      .expect(201);
    const bookId = String(added.body.bookId);
    const reading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: bookId },
    });

    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/rating`)
      .set(bearer())
      .send({ rating: 5, visibility: Visibility.PUBLIC })
      .expect(204);

    const beforeClear = publishedRatings.length;

    await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/rating`)
      .set(bearer())
      .send({ rating: null, visibility: Visibility.PRIVATE })
      .expect(204);

    expect(
      publishedRatings
        .slice(beforeClear)
        .filter((e) => e.payload.readingId === reading.id),
    ).toEqual([]);

    const stored = await prisma.client.reading.findUniqueOrThrow({
      where: { id: reading.id },
    });
    expect(stored.rating).toBeNull();
    expect(stored.ratingVisibility).toBe(Visibility.PRIVATE);

    const page = await request(app.getHttpServer())
      .get(`/api/v1/library/books/${bookId}`)
      .set(bearer())
      .expect(200);
    expect(page.body.readings[0].rating).toBeUndefined();
    expect(page.body.readings[0].ratingVisibility).toBe(Visibility.PRIVATE);

    // Invalid rating or another account's reading
    const invalidRating = await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/rating`)
      .set(bearer())
      .send({ rating: 6, visibility: Visibility.PRIVATE })
      .expect(400);
    expect(invalidRating.body.message).toEqual([LibraryErrors.RATING_INVALID]);

    const otherRating = await request(app.getHttpServer())
      .put(`/api/v1/library/readings/${reading.id}/rating`)
      .set(bearer(otherAccount.token))
      .send({ rating: 4, visibility: Visibility.PUBLIC })
      .expect(404);
    expect(otherRating.body.message).toEqual([LibraryErrors.READING_NOT_FOUND]);
  });

  test('page over the reading’s total: 400 QUOTE_PAGE_OVER_TOTAL', async () => {
    const work = await seedWork(app, account.token, { defaultPageCount: 200 });
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({
        workId: work.workId,
        choice: 'reading',
        startedOn: '2026-11-01',
      })
      .expect(201);
    const bookId = String(added.body.bookId);
    const reading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: bookId },
    });

    const createOver = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/quotes`)
      .set(bearer())
      .send({
        readingId: reading.id,
        text: 'Passou do limite.',
        page: 201,
        visibility: Visibility.PRIVATE,
      })
      .expect(400);
    expect(createOver.body.message).toEqual([
      LibraryErrors.QUOTE_PAGE_OVER_TOTAL,
    ]);

    const created = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/quotes`)
      .set(bearer())
      .send({
        readingId: reading.id,
        text: 'Dentro do limite.',
        page: 200,
        visibility: Visibility.PRIVATE,
      })
      .expect(201);
    const quoteId = String(created.body.quoteId);

    const patchOver = await request(app.getHttpServer())
      .patch(`/api/v1/library/quotes/${quoteId}`)
      .set(bearer())
      .send({ page: 201 })
      .expect(400);
    expect(patchOver.body.message).toEqual([
      LibraryErrors.QUOTE_PAGE_OVER_TOTAL,
    ]);

    const stored = await prisma.client.quote.findUniqueOrThrow({
      where: { id: quoteId },
    });
    expect(stored.page).toBe(200);
  });

  test('page above TOTAL_PAGES_MAX (including Postgres INT4 overflow) returns 400 QUOTE_PAGE_INVALID when totalPages is unknown', async () => {
    const work = await seedWork(app, account.token, { defaultPageCount: 200 });
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({
        workId: work.workId,
        choice: 'reading',
        startedOn: '2026-11-01',
      })
      .expect(201);
    const bookId = String(added.body.bookId);
    const reading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: bookId },
    });

    await request(app.getHttpServer())
      .patch(`/api/v1/library/readings/${reading.id}`)
      .set(bearer())
      .send({ totalPages: null })
      .expect(200);

    for (const badPage of [TOTAL_PAGES_MAX + 1, 2_147_483_648]) {
      const linkedCreate = await request(app.getHttpServer())
        .post(`/api/v1/library/books/${bookId}/quotes`)
        .set(bearer())
        .send({
          readingId: reading.id,
          text: 'Página fora do limite.',
          page: badPage,
          visibility: Visibility.PRIVATE,
        })
        .expect(400);
      expect(linkedCreate.body.message).toEqual([
        LibraryErrors.QUOTE_PAGE_INVALID,
      ]);

      const unlinkedCreate = await request(app.getHttpServer())
        .post(`/api/v1/library/books/${bookId}/quotes`)
        .set(bearer())
        .send({
          text: 'Sem leitura vinculada.',
          page: badPage,
          visibility: Visibility.PRIVATE,
        })
        .expect(400);
      expect(unlinkedCreate.body.message).toEqual([
        LibraryErrors.QUOTE_PAGE_INVALID,
      ]);
    }

    const validAtMax = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/quotes`)
      .set(bearer())
      .send({
        readingId: reading.id,
        text: 'No limite máximo permitido.',
        page: TOTAL_PAGES_MAX,
        visibility: Visibility.PRIVATE,
      })
      .expect(201);
    const quoteId = String(validAtMax.body.quoteId);

    for (const badPage of [TOTAL_PAGES_MAX + 1, 2_147_483_648]) {
      const patchRes = await request(app.getHttpServer())
        .patch(`/api/v1/library/quotes/${quoteId}`)
        .set(bearer())
        .send({ page: badPage })
        .expect(400);
      expect(patchRes.body.message).toEqual([LibraryErrors.QUOTE_PAGE_INVALID]);
    }

    const stored = await prisma.client.quote.findUniqueOrThrow({
      where: { id: quoteId },
    });
    expect(stored.page).toBe(TOTAL_PAGES_MAX);
  });

  test('a quote of another account: 404 QUOTE_NOT_FOUND on edit, delete and restore', async () => {
    const work = await seedWork(app, account.token);
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({ workId: work.workId, choice: 'to_read' })
      .expect(201);
    const bookId = String(added.body.bookId);

    const created = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/quotes`)
      .set(bearer())
      .send({
        text: 'Citação privada',
        page: 42,
        visibility: Visibility.PRIVATE,
      })
      .expect(201);
    const quoteId = String(created.body.quoteId);

    const editRes = await request(app.getHttpServer())
      .patch(`/api/v1/library/quotes/${quoteId}`)
      .set(bearer(otherAccount.token))
      .send({ text: 'Hijack' })
      .expect(404);
    expect(editRes.body.message).toEqual([LibraryErrors.QUOTE_NOT_FOUND]);

    const deleteRes = await request(app.getHttpServer())
      .delete(`/api/v1/library/quotes/${quoteId}`)
      .set(bearer(otherAccount.token))
      .expect(404);
    expect(deleteRes.body.message).toEqual([LibraryErrors.QUOTE_NOT_FOUND]);

    const restoreRes = await request(app.getHttpServer())
      .post(`/api/v1/library/quotes/${quoteId}/restore`)
      .set(bearer(otherAccount.token))
      .expect(404);
    expect(restoreRes.body.message).toEqual([LibraryErrors.QUOTE_NOT_FOUND]);

    const stored = await prisma.client.quote.findUniqueOrThrow({
      where: { id: quoteId },
    });
    expect(stored.text).toBe('Citação privada');
    expect(stored.deletedAt).toBeNull();
  });

  test('delete then restore brings the quote back on the book page and handles public quote events', async () => {
    const work = await seedWork(app, account.token, { defaultPageCount: 320 });
    const added = await request(app.getHttpServer())
      .post('/api/v1/library/books')
      .set(bearer())
      .send({
        workId: work.workId,
        choice: 'reading',
        startedOn: '2026-11-01',
      })
      .expect(201);
    const bookId = String(added.body.bookId);
    const reading = await prisma.client.reading.findFirstOrThrow({
      where: { libraryItemId: bookId },
    });

    const beforeQuoteEvents = publishedQuotes.length;

    const firstRes = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/quotes`)
      .set(bearer())
      .send({
        readingId: reading.id,
        text: '  Primeira citação  ',
        page: 12,
        visibility: Visibility.PRIVATE,
      })
      .expect(201);
    const firstQuoteId = String(firstRes.body.quoteId);

    await new Promise((resolve) => setTimeout(resolve, 5));

    const secondRes = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/quotes`)
      .set(bearer())
      .send({
        text: 'Segunda citação pública',
        page: 88,
        visibility: Visibility.PUBLIC,
      })
      .expect(201);
    const secondQuoteId = String(secondRes.body.quoteId);

    // Only the public quote published
    expect(
      publishedQuotes
        .slice(beforeQuoteEvents)
        .filter((e) => e.payload.workId === work.workId),
    ).toEqual([
      {
        name: LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
        occurredAt: expect.any(Date),
        payload: {
          accountId: account.id,
          workId: work.workId,
          quoteId: secondQuoteId,
        },
      },
    ]);

    // Book page lists newest first with readingNumber resolved
    const initialPage = await request(app.getHttpServer())
      .get(`/api/v1/library/books/${bookId}`)
      .set(bearer())
      .expect(200);
    expect(initialPage.body.quotes).toEqual([
      {
        quoteId: secondQuoteId,
        text: 'Segunda citação pública',
        page: 88,
        visibility: Visibility.PUBLIC,
        createdAt: expect.any(String),
      },
      {
        quoteId: firstQuoteId,
        readingId: reading.id,
        readingNumber: 1,
        text: 'Primeira citação',
        page: 12,
        visibility: Visibility.PRIVATE,
        createdAt: expect.any(String),
      },
    ]);

    // Delete first quote -> disappears from book page; editing deleted quote fails 404; deleting again is 204
    await request(app.getHttpServer())
      .delete(`/api/v1/library/quotes/${firstQuoteId}`)
      .set(bearer())
      .expect(204);
    await request(app.getHttpServer())
      .delete(`/api/v1/library/quotes/${firstQuoteId}`)
      .set(bearer())
      .expect(204);

    const editDeleted = await request(app.getHttpServer())
      .patch(`/api/v1/library/quotes/${firstQuoteId}`)
      .set(bearer())
      .send({ text: 'Cannot edit deleted' })
      .expect(404);
    expect(editDeleted.body.message).toEqual([LibraryErrors.QUOTE_NOT_FOUND]);

    const afterDeletePage = await request(app.getHttpServer())
      .get(`/api/v1/library/books/${bookId}`)
      .set(bearer())
      .expect(200);
    expect(
      afterDeletePage.body.quotes.map((q: { quoteId: string }) => q.quoteId),
    ).toEqual([secondQuoteId]);

    // Restore first quote (and idempotent second restore) -> comes back on the book page
    await request(app.getHttpServer())
      .post(`/api/v1/library/quotes/${firstQuoteId}/restore`)
      .set(bearer())
      .expect(204);
    await request(app.getHttpServer())
      .post(`/api/v1/library/quotes/${firstQuoteId}/restore`)
      .set(bearer())
      .expect(204);

    const afterRestorePage = await request(app.getHttpServer())
      .get(`/api/v1/library/books/${bookId}`)
      .set(bearer())
      .expect(200);
    expect(
      afterRestorePage.body.quotes.map((q: { quoteId: string }) => q.quoteId),
    ).toEqual([secondQuoteId, firstQuoteId]);

    // Edit first quote to become public, then edit text again, then edit only page
    await request(app.getHttpServer())
      .patch(`/api/v1/library/quotes/${firstQuoteId}`)
      .set(bearer())
      .send({ visibility: Visibility.PUBLIC })
      .expect(204);
    await request(app.getHttpServer())
      .patch(`/api/v1/library/quotes/${firstQuoteId}`)
      .set(bearer())
      .send({ text: 'Texto atualizado' })
      .expect(204);
    await request(app.getHttpServer())
      .patch(`/api/v1/library/quotes/${firstQuoteId}`)
      .set(bearer())
      .send({ page: 15 })
      .expect(204);

    const firstEvents = publishedQuotes
      .slice(beforeQuoteEvents)
      .filter((e) => e.payload.quoteId === firstQuoteId);
    expect(firstEvents).toHaveLength(2);

    // Text over max length fails 400 QUOTE_TEXT_TOO_LONG
    const tooLong = await request(app.getHttpServer())
      .post(`/api/v1/library/books/${bookId}/quotes`)
      .set(bearer())
      .send({
        text: 'a'.repeat(QUOTE_TEXT_MAX_LENGTH + 1),
        page: 10,
        visibility: Visibility.PRIVATE,
      })
      .expect(400);
    expect(tooLong.body.message).toEqual([LibraryErrors.QUOTE_TEXT_TOO_LONG]);
  });

  test('Swagger exposes rating and quote routes and DTOs under the library tag', () => {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().addBearerAuth().build(),
    );

    const operations = Object.entries(document.paths).flatMap(([path, item]) =>
      (['put', 'post', 'patch', 'delete'] as const)
        .filter((method) => {
          const op = item[method];
          return op !== undefined && op.tags?.includes('library');
        })
        .map((method) => `${method.toUpperCase()} ${path}`),
    );

    expect(operations).toEqual(
      expect.arrayContaining([
        'PUT /api/v1/library/readings/{readingId}/rating',
        'POST /api/v1/library/books/{bookId}/quotes',
        'PATCH /api/v1/library/quotes/{quoteId}',
        'DELETE /api/v1/library/quotes/{quoteId}',
        'POST /api/v1/library/quotes/{quoteId}/restore',
      ]),
    );

    const schemas = document.components?.schemas ?? {};
    expect(schemas).toHaveProperty('SavedQuoteResponse');
    expect(schemas).toHaveProperty('RateReadingBody');
    expect(schemas).toHaveProperty('SaveQuoteBody');
    expect(schemas).toHaveProperty('UpdateQuoteBody');
  });
});
