import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { ExternalProvider } from '@literaclubs/catalog';
import { PrismaService } from '../../../../../db/prisma.service';
import {
  cleanupAccess,
  createTestAccount,
  type TestAccount,
} from '../../../../access/controller/__tests__/mock/access-e2e.mock';
import {
  cleanupCatalog,
  createCatalogE2eApp,
  FakeBookSource,
  openLibraryCandidate,
  randomIsbn13,
} from '../mock/catalog-e2e.mock';

// Needs Postgres with the migrations applied and JWT_SECRET in .env. Both book sources are fakes. Every test uses its own
// random ISBN and external ids, and the suite deletes only what it created.
describe('catalog imports (e2e)', () => {
  let app: INestApplication<App>;
  let openLibrary: FakeBookSource;
  let brasilApi: FakeBookSource;
  let prisma: PrismaService;
  let account: TestAccount;
  const workIds: string[] = [];

  const bearer = () => ({ Authorization: `Bearer ${account.token}` });
  const olId = (suffix: 'M' | 'W') =>
    `OL${Math.floor(Math.random() * 1e9)}${suffix}`;
  const post = (path: string) => request(app.getHttpServer()).post(path);
  const remember = (workId: string) => {
    workIds.push(workId);
    return workId;
  };

  beforeAll(async () => {
    ({ app, openLibrary, brasilApi } = await createCatalogE2eApp());
    prisma = app.get(PrismaService);
    account = await createTestAccount(app, `catalog-${randomUUID()}`);
  });

  afterAll(async () => {
    await cleanupCatalog(prisma, workIds);
    await cleanupAccess(prisma, { accountIds: [account.id] });
    await app.close();
  });

  test('without a token answers 401', async () => {
    await post('/api/v1/catalog/imports/isbn')
      .send({ isbn: randomIsbn13() })
      .expect(401);
    await post('/api/v1/catalog/imports')
      .send({ provider: 'open_library', externalId: 'OL1M' })
      .expect(401);
    await post('/api/v1/catalog/books')
      .send({ title: 'Livro', authors: ['Autora'] })
      .expect(401);
  });

  test('POST /catalog/imports/isbn creates once, then answers 200 with the same ids', async () => {
    const isbn = randomIsbn13();
    openLibrary.knowsIsbn(
      isbn,
      openLibraryCandidate(olId('M'), olId('W'), { isbn13: isbn }),
    );

    const first = await post('/api/v1/catalog/imports/isbn')
      .set(bearer())
      .send({ isbn })
      .expect(201);
    remember(first.body.workId);
    const second = await post('/api/v1/catalog/imports/isbn')
      .set(bearer())
      .send({ isbn })
      .expect(200);

    expect(first.body.created).toBe(true);
    expect(second.body).toEqual({ ...first.body, created: false });
  });

  test('an invalid ISBN answers 400 INVALID_ISBN', async () => {
    const response = await post('/api/v1/catalog/imports/isbn')
      .set(bearer())
      .send({ isbn: '123' })
      .expect(400);

    expect(response.body.message).toEqual(['INVALID_ISBN']);
  });

  test('ISBN unknown to every source answers 404 ISBN_NOT_FOUND', async () => {
    const response = await post('/api/v1/catalog/imports/isbn')
      .set(bearer())
      .send({ isbn: randomIsbn13(true) })
      .expect(404);

    expect(response.body.message).toEqual(['ISBN_NOT_FOUND']);
  });

  test('both sources down answers 503 CATALOG_SOURCE_UNAVAILABLE', async () => {
    const isbn = randomIsbn13(true);
    brasilApi.failsForIsbn(isbn);
    openLibrary.failsForIsbn(isbn);

    const response = await post('/api/v1/catalog/imports/isbn')
      .set(bearer())
      .send({ isbn })
      .expect(503);

    expect(response.body.message).toEqual(['CATALOG_SOURCE_UNAVAILABLE']);
  });

  test('POST /catalog/imports re-reads the source and groups with the ISBN import', async () => {
    const isbn = randomIsbn13();
    const editionId = olId('M');
    const workId = olId('W');
    const title = `Livro agrupado ${randomUUID()}`;
    openLibrary.knowsIsbn(
      isbn,
      openLibraryCandidate(editionId, workId, { isbn13: isbn, title }),
    );
    const otherEditionId = olId('M');
    openLibrary.knowsExternalId(
      otherEditionId,
      openLibraryCandidate(otherEditionId, workId, { title }),
    );

    const byIsbn = await post('/api/v1/catalog/imports/isbn')
      .set(bearer())
      .send({ isbn })
      .expect(201);
    remember(byIsbn.body.workId);
    const sameEdition = await post('/api/v1/catalog/imports')
      .set(bearer())
      .send({ provider: ExternalProvider.OPEN_LIBRARY, externalId: editionId })
      .expect(200);
    const otherEdition = await post('/api/v1/catalog/imports')
      .set(bearer())
      .send({
        provider: ExternalProvider.OPEN_LIBRARY,
        externalId: otherEditionId,
      })
      .expect(201);

    expect(sameEdition.body).toEqual({ ...byIsbn.body, created: false });
    expect(otherEdition.body.workId).toBe(byIsbn.body.workId);
    expect(otherEdition.body.editionId).not.toBe(byIsbn.body.editionId);
  });

  test('POST /catalog/imports refuses an unknown provider and a book no source has', async () => {
    const invalid = await post('/api/v1/catalog/imports')
      .set(bearer())
      .send({ provider: 'google_books', externalId: 'x' })
      .expect(400);
    const missing = await post('/api/v1/catalog/imports')
      .set(bearer())
      .send({ provider: ExternalProvider.OPEN_LIBRARY, externalId: olId('M') })
      .expect(404);

    expect(invalid.body.message).toEqual(['EXTERNAL_PROVIDER_INVALID']);
    expect(missing.body.message).toEqual(['EXTERNAL_BOOK_NOT_FOUND']);
  });

  test('POST /catalog/books creates a manual, unreviewed book', async () => {
    const response = await post('/api/v1/catalog/books')
      .set(bearer())
      .send({
        title: `Livro manual ${randomUUID()}`,
        authors: ['Autora Manual'],
        pageCount: 120,
      })
      .expect(201);
    remember(response.body.workId);

    const work = await prisma.client.work.findUniqueOrThrow({
      where: { id: response.body.workId },
    });
    const edition = await prisma.client.edition.findUniqueOrThrow({
      where: { id: response.body.editionId },
    });
    expect(response.body.created).toBe(true);
    expect(work).toMatchObject({
      sourceProvider: 'manual',
      reviewStatus: 'unreviewed',
      createdBy: account.id,
    });
    expect(edition).toMatchObject({
      workId: work.id,
      pageCount: 120,
      sourceProvider: 'manual',
      reviewStatus: 'unreviewed',
      createdBy: account.id,
    });
  });

  test('POST /catalog/books with empty authors answers 400 WORK_AUTHOR_REQUIRED', async () => {
    const response = await post('/api/v1/catalog/books')
      .set(bearer())
      .send({ title: 'Livro sem autor', authors: [] })
      .expect(400);

    expect(response.body.message).toEqual(['WORK_AUTHOR_REQUIRED']);
  });

  test('two parallel ISBN imports leave one edition', async () => {
    const isbn = randomIsbn13();
    openLibrary.knowsIsbn(
      isbn,
      openLibraryCandidate(olId('M'), olId('W'), { isbn13: isbn }),
    );

    const responses = await Promise.all([
      post('/api/v1/catalog/imports/isbn').set(bearer()).send({ isbn }),
      post('/api/v1/catalog/imports/isbn').set(bearer()).send({ isbn }),
    ]);
    // Only the winner's work is kept: the loser's work was never written.
    remember(responses[0].body.workId);
    remember(responses[1].body.workId);

    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 201,
    ]);
    expect(responses[0].body.editionId).toBe(responses[1].body.editionId);
    expect(await prisma.client.edition.count({ where: { isbn13: isbn } })).toBe(
      1,
    );
  });

  test('GET /catalog/works/:id/editions lists the editions, answers 404 WORK_NOT_FOUND and 400 INVALID_ID', async () => {
    const isbn = randomIsbn13();
    openLibrary.knowsIsbn(
      isbn,
      openLibraryCandidate(olId('M'), olId('W'), { isbn13: isbn }),
    );
    const imported = await post('/api/v1/catalog/imports/isbn')
      .set(bearer())
      .send({ isbn })
      .expect(201);
    remember(imported.body.workId);
    const get = (path: string) => request(app.getHttpServer()).get(path);

    const listed = await get(
      `/api/v1/catalog/works/${imported.body.workId}/editions`,
    )
      .set(bearer())
      .expect(200);
    const missing = await get(`/api/v1/catalog/works/${randomUUID()}/editions`)
      .set(bearer())
      .expect(404);
    const invalid = await get('/api/v1/catalog/works/not-a-uuid/editions')
      .set(bearer())
      .expect(400);
    await get(`/api/v1/catalog/works/${imported.body.workId}/editions`).expect(
      401,
    );

    expect(listed.body).toEqual([
      expect.objectContaining({
        editionId: imported.body.editionId,
        workId: imported.body.workId,
        isbn13: isbn,
        format: 'physical',
        isDefault: true,
        unreviewed: true,
      }),
    ]);
    expect(missing.body.message).toEqual(['WORK_NOT_FOUND']);
    expect(invalid.body.message).toEqual(['INVALID_ID']);
  });

  test('two parallel imports of two editions of the same new work answer 201 and 201 with one work', async () => {
    const workId = olId('W');
    const title = `Livro concorrente ${randomUUID()}`;
    const editions = [olId('M'), olId('M')];
    for (const editionId of editions) {
      openLibrary.knowsExternalId(
        editionId,
        openLibraryCandidate(editionId, workId, {
          isbn13: randomIsbn13(),
          title,
        }),
      );
    }

    const responses = await Promise.all(
      editions.map((externalId) =>
        post('/api/v1/catalog/imports')
          .set(bearer())
          .send({ provider: ExternalProvider.OPEN_LIBRARY, externalId }),
      ),
    );
    const [first] = responses;
    if (first.body.workId) remember(first.body.workId);

    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    expect(responses[1].body.workId).toBe(first.body.workId);
    expect(responses[1].body.editionId).not.toBe(first.body.editionId);
    expect(
      await prisma.client.work.count({
        where: { externalRefs: { some: { externalId: workId } } },
      }),
    ).toBe(1);
    expect(
      await prisma.client.edition.count({
        where: { workId: first.body.workId },
      }),
    ).toBe(2);
  });
});
