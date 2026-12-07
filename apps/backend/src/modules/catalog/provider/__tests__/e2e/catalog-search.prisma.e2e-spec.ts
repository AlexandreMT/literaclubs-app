import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import {
  cleanupCatalog,
  randomIsbn13,
} from '../../../controller/__tests__/mock/catalog-e2e.mock';
import { CatalogSearchPrisma } from '../../catalog-search.prisma';

// Needs Postgres with the migrations applied. Every test seeds works whose title and author carry a random word, so
// searches find only them; the suite deletes only what it created.
describe('CatalogSearchPrisma (e2e)', () => {
  let prisma: PrismaService;
  let search: CatalogSearchPrisma;
  let close: () => Promise<void>;
  const workIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    prisma = moduleRef.get(PrismaService);
    search = moduleRef.get(CatalogSearchPrisma);
    close = () => moduleRef.close();
  });

  afterAll(async () => {
    await cleanupCatalog(prisma, workIds);
    await close();
  });

  const word = () => `zq${randomUUID().replace(/-/g, '').slice(0, 12)}`;

  async function seedWork(
    title: string,
    authorName: string,
    edition: {
      isbn13?: string;
      pageCount?: number;
      coverUrl?: string;
      publishedOn?: string;
      precision?: string;
      reviewStatus?: string;
    } = {},
  ) {
    const workId = randomUUID();
    const editionId = randomUUID();
    workIds.push(workId);
    await prisma.client.work.create({
      data: {
        id: workId,
        title,
        normalizedTitle: title.toLowerCase(),
        reviewStatus: edition.reviewStatus ?? 'unreviewed',
        sourceProvider: 'manual',
        externalRefs: {
          create: { provider: 'open_library', externalId: `OL${word()}W` },
        },
        authors: {
          create: {
            position: 0,
            author: {
              create: {
                id: randomUUID(),
                name: authorName,
                normalizedName: `${authorName.toLowerCase()}-${randomUUID()}`,
                sourceProvider: 'manual',
              },
            },
          },
        },
      },
    });
    await prisma.client.edition.create({
      data: {
        id: editionId,
        workId,
        title,
        isbn13: edition.isbn13,
        pageCount: edition.pageCount,
        coverUrl: edition.coverUrl,
        publishedOn: edition.publishedOn
          ? new Date(`${edition.publishedOn}T00:00:00Z`)
          : undefined,
        publishedOnPrecision: edition.precision,
        format: 'physical',
        reviewStatus: 'unreviewed',
        sourceProvider: 'manual',
      },
    });
    await prisma.client.work.update({
      where: { id: workId },
      data: { defaultEditionId: editionId },
    });
    return { workId, editionId };
  }

  test('finds a work by a title fragment and fills every field of the hit', async () => {
    const key = word();
    const isbn13 = randomIsbn13();
    const { workId } = await seedWork(`Casa ${key} Grande`, 'Autora Um', {
      isbn13,
      pageCount: 321,
      coverUrl: 'https://covers.example/c.jpg',
      publishedOn: '2019-01-01',
      precision: 'year',
    });

    const result = await search.execute({
      titleText: key.slice(2, 10),
      limit: 10,
    });

    expect(result.isFailure).toBe(false);
    expect(result.instance).toHaveLength(1);
    const [hit] = result.instance;
    expect(hit).toMatchObject({
      workId,
      title: `Casa ${key} Grande`,
      authors: ['Autora Um'],
      normalizedTitle: `casa ${key} grande`,
      isbn13s: [isbn13],
      year: 2019,
      coverUrl: 'https://covers.example/c.jpg',
      pageCount: 321,
      unreviewed: true,
    });
    expect(hit.externalWorkIds).toHaveLength(1);
    expect(hit.normalizedFirstAuthor).toMatch(/^autora um-/);
  });

  test('reviewed works are not marked unreviewed', async () => {
    const key = word();
    await seedWork(`Livro ${key}`, 'Autora', { reviewStatus: 'reviewed' });
    const result = await search.execute({ titleText: key, limit: 10 });
    expect(result.instance[0]?.unreviewed).toBe(false);
  });

  test('finds a work by an author fragment', async () => {
    const key = word();
    const { workId } = await seedWork(`Titulo ${word()}`, `Autor ${key}`);
    const result = await search.execute({
      titleText: 'nada-que-case',
      nameText: key,
      limit: 10,
    });
    expect(result.instance.map((hit) => hit.workId)).toEqual([workId]);
  });

  test('finds a work by an ISBN-13 of one of its editions', async () => {
    const isbn13 = randomIsbn13();
    const { workId } = await seedWork(`Isbn ${word()}`, 'Autora', { isbn13 });
    const result = await search.execute({ isbn13, limit: 10 });
    expect(result.instance.map((hit) => hit.workId)).toEqual([workId]);
  });

  test('respects the limit and orders by title', async () => {
    const key = word();
    await seedWork(`${key} c`, 'Autora');
    await seedWork(`${key} a`, 'Autora');
    await seedWork(`${key} b`, 'Autora');
    const result = await search.execute({ titleText: key, limit: 2 });
    expect(result.instance.map((hit) => hit.title)).toEqual([
      `${key} a`,
      `${key} b`,
    ]);
  });

  test('text goes in as a parameter: quotes and SQL are data, not statements', async () => {
    await seedWork(`Livro ${word()}`, 'Autora');
    const result = await search.execute({
      titleText: `x'; DROP TABLE work; --`,
      nameText: `y'); DELETE FROM author; --`,
      isbn13: `1' OR '1'='1`,
      limit: 10,
    });
    expect(result.isFailure).toBe(false);
    expect(result.instance).toEqual([]);
    expect(await prisma.client.work.count()).toBeGreaterThan(0);
  });

  test('an empty search finds nothing', async () => {
    const result = await search.execute({ limit: 10 });
    expect(result.instance).toEqual([]);
  });
});
