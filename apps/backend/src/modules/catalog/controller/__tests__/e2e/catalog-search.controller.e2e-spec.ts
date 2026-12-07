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

// Needs Postgres with the migrations applied and JWT_SECRET in .env. Both book sources are fakes. The cache lives as long as
// the app, so every test searches its own random word and uses its own random ISBN.
describe('catalog search (e2e)', () => {
  let app: INestApplication<App>;
  let openLibrary: FakeBookSource;
  let prisma: PrismaService;
  let account: TestAccount;
  const workIds: string[] = [];

  const bearer = () => ({ Authorization: `Bearer ${account.token}` });
  const word = () => `zq${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const olId = (suffix: 'M' | 'W') =>
    `OL${Math.floor(Math.random() * 1e9)}${suffix}`;
  const get = (q: string) =>
    request(app.getHttpServer())
      .get('/api/v1/catalog/search')
      .query({ q })
      .set(bearer());

  beforeAll(async () => {
    ({ app, openLibrary } = await createCatalogE2eApp());
    prisma = app.get(PrismaService);
    account = await createTestAccount(app, `catalog-search-${randomUUID()}`);
  });

  afterAll(async () => {
    await cleanupCatalog(prisma, workIds);
    await cleanupAccess(prisma, { accountIds: [account.id] });
    await app.close();
  });

  test('without a token answers 401', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/catalog/search')
      .query({ q: 'dom casmurro' })
      .expect(401);
  });

  test('q with 2 characters answers 400 SEARCH_QUERY_TOO_SHORT; a missing q too', async () => {
    const short = await get('ab').expect(400);
    expect(short.body.message).toEqual(['SEARCH_QUERY_TOO_SHORT']);
    await request(app.getHttpServer())
      .get('/api/v1/catalog/search')
      .set(bearer())
      .expect(400);
  });

  test('own and external rows come back, own first, with no duplicate of an imported book', async () => {
    const key = word();
    const isbn = randomIsbn13();
    const title = `Livro ${key}`;
    const imported = openLibraryCandidate(olId('M'), olId('W'), {
      isbn13: isbn,
      title,
    });
    openLibrary.knowsIsbn(isbn, imported);
    const created = await request(app.getHttpServer())
      .post('/api/v1/catalog/imports/isbn')
      .set(bearer())
      .send({ isbn })
      .expect(201);
    workIds.push(created.body.workId);

    const other = openLibraryCandidate(olId('M'), olId('W'), {
      title: `Outro ${key}`,
    });
    openLibrary.knowsSearch(key, [imported, other]);

    const { body } = await get(key).expect(200);

    expect(body.externalUnavailable).toBe(false);
    expect(body.rows).toHaveLength(2);
    expect(body.rows[0]).toMatchObject({
      origin: 'catalog',
      workId: created.body.workId,
      title,
    });
    expect(body.rows[1]).toMatchObject({
      origin: 'external',
      title: `Outro ${key}`,
      external: {
        provider: ExternalProvider.OPEN_LIBRARY,
        externalId: other.source.externalId,
      },
    });
  });

  test('Open Library down answers 200 with the own rows and externalUnavailable true', async () => {
    const key = word();
    const isbn = randomIsbn13();
    openLibrary.knowsIsbn(
      isbn,
      openLibraryCandidate(olId('M'), olId('W'), {
        isbn13: isbn,
        title: `Livro ${key}`,
      }),
    );
    const created = await request(app.getHttpServer())
      .post('/api/v1/catalog/imports/isbn')
      .set(bearer())
      .send({ isbn })
      .expect(201);
    workIds.push(created.body.workId);
    openLibrary.failsForSearch(key);

    const { body } = await get(key).expect(200);

    expect(body.externalUnavailable).toBe(true);
    expect(body.rows.map((row: { workId: string }) => row.workId)).toEqual([
      created.body.workId,
    ]);
  });

  test('an ISBN with hyphens finds the imported edition', async () => {
    const isbn = randomIsbn13();
    const title = `Livro ${word()}`;
    openLibrary.knowsIsbn(
      isbn,
      openLibraryCandidate(olId('M'), olId('W'), { isbn13: isbn, title }),
    );
    const created = await request(app.getHttpServer())
      .post('/api/v1/catalog/imports/isbn')
      .set(bearer())
      .send({ isbn })
      .expect(201);
    workIds.push(created.body.workId);
    const hyphenated = `${isbn.slice(0, 3)}-${isbn.slice(3, 5)}-${isbn.slice(5, 8)}-${isbn.slice(8, 12)}-${isbn.slice(12)}`;

    const { body } = await get(hyphenated).expect(200);

    expect(body.externalUnavailable).toBe(false);
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]).toMatchObject({
      origin: 'catalog',
      workId: created.body.workId,
      title,
    });
  });

  test('wildcards and quotes in q are plain text: no row of the catalog matches them', async () => {
    const percent = await get('%%%').expect(200);
    expect(
      percent.body.rows.filter(
        (row: { origin: string }) => row.origin === 'catalog',
      ),
    ).toEqual([]);
    const quote = await get(`x'; DROP TABLE work; --`).expect(200);
    expect(quote.body.rows).toEqual([]);
  });
});
