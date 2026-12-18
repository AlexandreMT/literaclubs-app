import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { CatalogTextNormalizer } from '@literaclubs/catalog';
import { PrismaService } from '../../../../../db/prisma.service';
import {
  cleanupAccess,
  createTestAccount,
  type TestAccount,
} from '../../../../access/controller/__tests__/mock/access-e2e.mock';
import { createCatalogE2eApp } from '../mock/catalog-e2e.mock';

// Needs Postgres with the migrations applied and JWT_SECRET in .env. Genres carry a random word, so searches find only them.
describe('catalog genres (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let account: TestAccount;
  const genreIds: string[] = [];
  const word = `zq${randomUUID().replace(/-/g, '').slice(0, 10)}`;

  const bearer = () => ({ Authorization: `Bearer ${account.token}` });
  const get = (query: Record<string, string>) =>
    request(app.getHttpServer())
      .get('/api/v1/catalog/genres')
      .query(query)
      .set(bearer());

  beforeAll(async () => {
    ({ app } = await createCatalogE2eApp());
    prisma = app.get(PrismaService);
    account = await createTestAccount(app, `catalog-genres-${randomUUID()}`);
    for (const [index, name] of [
      `${word}romance`,
      `${word}romance histórico`,
      `${word}romance policial`,
    ].entries()) {
      const id = randomUUID();
      genreIds.push(id);
      await prisma.client.genre.create({
        data: {
          id,
          key: `${word}-${index}`,
          sortOrder: 1000 + index,
          translations: {
            create: {
              locale: 'pt-BR',
              name,
              normalizedName: CatalogTextNormalizer.title(name),
            },
          },
        },
      });
    }
  });

  afterAll(async () => {
    await prisma.client.genre.deleteMany({ where: { id: { in: genreIds } } });
    await cleanupAccess(prisma, { accountIds: [account.id] });
    await app.close();
  });

  test('without a token answers 401', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/catalog/genres')
      .expect(401);
  });

  test('query and limit answer 200 with { id, key, name } rows', async () => {
    const response = await get({ query: `${word}rom`, limit: '2' }).expect(200);

    expect(response.body).toHaveLength(2);
    expect(response.body[0]).toEqual({
      id: genreIds[0],
      key: `${word}-0`,
      name: `${word}romance`,
    });
    expect(Object.keys(response.body[1]).sort()).toEqual(['id', 'key', 'name']);
  });

  test('no query lists genres with the default limit', async () => {
    const response = await get({}).expect(200);

    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body.length).toBeLessThanOrEqual(10);
  });

  test('limit 50 answers 400 GENRE_SEARCH_LIMIT_INVALID', async () => {
    const response = await get({ query: 'rom', limit: '50' }).expect(400);

    expect(response.body.message).toEqual(['GENRE_SEARCH_LIMIT_INVALID']);
  });

  test('a limit that is no number answers 400 GENRE_SEARCH_LIMIT_INVALID', async () => {
    const response = await get({ limit: 'abc' }).expect(400);

    expect(response.body.message).toEqual(['GENRE_SEARCH_LIMIT_INVALID']);
  });

  test('a query over 80 characters answers 400 GENRE_SEARCH_QUERY_TOO_LONG', async () => {
    const response = await get({ query: 'a'.repeat(81) }).expect(400);

    expect(response.body.message).toEqual(['GENRE_SEARCH_QUERY_TOO_LONG']);
  });

  test('resolves Accept-Language (pt-BR, en, es, and unsupported ja -> en)', async () => {
    const multiId = randomUUID();
    genreIds.push(multiId);
    const translations = [
      { locale: 'pt-BR', name: `${word}multipt` },
      { locale: 'en', name: `${word}multien` },
      { locale: 'es', name: `${word}multies` },
    ];
    await prisma.client.genre.create({
      data: {
        id: multiId,
        key: `${word}-multi`,
        sortOrder: 999,
        translations: {
          create: translations.map(({ locale, name }) => ({
            locale,
            name,
            normalizedName: CatalogTextNormalizer.title(name),
          })),
        },
      },
    });

    const cases: Array<[string, string]> = [
      ['pt-BR', `${word}multipt`],
      ['en', `${word}multien`],
      ['es', `${word}multies`],
      ['ja', `${word}multien`],
    ];
    for (const [acceptLanguage, expectedName] of cases) {
      const response = await get({ query: `${word}multi` })
        .set('Accept-Language', acceptLanguage)
        .expect(200);
      expect(response.body).toEqual([
        { id: multiId, key: `${word}-multi`, name: expectedName },
      ]);
    }
  });
});
