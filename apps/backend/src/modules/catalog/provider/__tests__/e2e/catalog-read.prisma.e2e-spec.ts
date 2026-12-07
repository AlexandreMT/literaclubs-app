import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { EditionFormat } from '@literaclubs/catalog';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { cleanupCatalog } from '../../../controller/__tests__/mock/catalog-e2e.mock';
import {
  WorkEditionsPrisma,
  WorkSummariesPrisma,
} from '../../catalog-read.prisma';

// Needs Postgres with the migrations applied. Every test creates its own works with random ids and the suite deletes only those.
describe('catalog read queries (e2e)', () => {
  let prisma: PrismaService;
  let summaries: WorkSummariesPrisma;
  let editions: WorkEditionsPrisma;
  let close: () => Promise<void>;
  const workIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    prisma = moduleRef.get(PrismaService);
    summaries = moduleRef.get(WorkSummariesPrisma);
    editions = moduleRef.get(WorkEditionsPrisma);
    close = () => moduleRef.close();
  });

  afterAll(async () => {
    await cleanupCatalog(prisma, workIds);
    await close();
  });

  type EditionSeed = {
    id?: string;
    createdAt?: Date;
    pageCount?: number;
    coverUrl?: string;
    publishedOn?: { day: string; precision: string };
    isbn13?: string;
  };

  async function seedWork(
    title: string,
    authorNames: string[],
    seeds: EditionSeed[],
    defaultIndex: number | null,
  ) {
    const workId = randomUUID();
    workIds.push(workId);
    const editionIds = seeds.map((seed) => seed.id ?? randomUUID());
    await prisma.client.work.create({
      data: {
        id: workId,
        title,
        normalizedTitle: title.toLowerCase(),
        reviewStatus: 'unreviewed',
        sourceProvider: 'manual',
        authors: {
          create: authorNames.map((name, position) => ({
            position,
            author: {
              create: {
                id: randomUUID(),
                name,
                normalizedName: `${name.toLowerCase()}-${randomUUID()}`,
                sourceProvider: 'manual',
              },
            },
          })),
        },
      },
    });
    for (const [index, seed] of seeds.entries()) {
      await prisma.client.edition.create({
        data: {
          id: editionIds[index],
          workId,
          title,
          isbn13: seed.isbn13,
          pageCount: seed.pageCount,
          coverUrl: seed.coverUrl,
          publishedOn: seed.publishedOn
            ? new Date(`${seed.publishedOn.day}T00:00:00Z`)
            : undefined,
          publishedOnPrecision: seed.publishedOn?.precision,
          format: 'physical',
          reviewStatus: 'unreviewed',
          sourceProvider: 'manual',
          createdAt: seed.createdAt,
        },
      });
    }
    if (defaultIndex !== null) {
      await prisma.client.work.update({
        where: { id: workId },
        data: { defaultEditionId: editionIds[defaultIndex] },
      });
    }
    return { workId, editionIds };
  }

  test('summaries keep the requested order and skip unknown ids', async () => {
    const first = await seedWork(
      `Primeiro ${randomUUID()}`,
      ['Autora A'],
      [{}],
      0,
    );
    const second = await seedWork(
      `Segundo ${randomUUID()}`,
      ['Autora B'],
      [{}],
      0,
    );

    const result = await summaries.execute([
      second.workId,
      randomUUID(),
      first.workId,
    ]);

    expect(result.isFailure).toBe(false);
    expect(result.instance.map((summary) => summary.workId)).toEqual([
      second.workId,
      first.workId,
    ]);
  });

  test('a summary carries the default edition cover, pages and year, and the authors in order', async () => {
    const { workId, editionIds } = await seedWork(
      `Com padrao ${randomUUID()}`,
      ['Segunda Autora', 'Primeira Autora'],
      [
        { pageCount: 100 },
        {
          pageCount: 321,
          coverUrl: 'https://covers.example/cover.jpg',
          publishedOn: { day: '2019-01-01', precision: 'year' },
        },
      ],
      1,
    );
    const bare = await seedWork(
      `Sem padrao ${randomUUID()}`,
      ['Autora C'],
      [{}],
      null,
    );

    const result = await summaries.execute([workId, bare.workId]);

    expect(result.instance).toEqual([
      {
        workId,
        title: expect.any(String),
        authors: ['Segunda Autora', 'Primeira Autora'],
        unreviewed: true,
        defaultEdition: {
          editionId: editionIds[1],
          coverUrl: 'https://covers.example/cover.jpg',
          pageCount: 321,
          publishedYear: 2019,
        },
      },
      {
        workId: bare.workId,
        title: expect.any(String),
        authors: ['Autora C'],
        unreviewed: true,
        defaultEdition: null,
      },
    ]);
  });

  test('summaries of no ids answer an empty list', async () => {
    const result = await summaries.execute([]);

    expect(result.instance).toEqual([]);
  });

  test('editions list the default first, with isDefault, then by creation', async () => {
    const { workId, editionIds } = await seedWork(
      `Edicoes ${randomUUID()}`,
      ['Autora D'],
      [
        { createdAt: new Date('2024-01-01T00:00:00Z') },
        {
          createdAt: new Date('2024-02-01T00:00:00Z'),
          publishedOn: { day: '2020-03-01', precision: 'month' },
        },
        { createdAt: new Date('2024-03-01T00:00:00Z') },
      ],
      2,
    );

    const result = await editions.execute(workId);

    expect(result.isFailure).toBe(false);
    const list = result.instance ?? [];
    expect(list.map((edition) => edition.editionId)).toEqual([
      editionIds[2],
      editionIds[0],
      editionIds[1],
    ]);
    expect(list.map((edition) => edition.isDefault)).toEqual([
      true,
      false,
      false,
    ]);
    expect(list[2]).toMatchObject({
      workId,
      format: EditionFormat.PHYSICAL,
      publishedOn: '2020-03',
      unreviewed: true,
    });
  });

  test('editions of an unknown work answer null', async () => {
    const result = await editions.execute(randomUUID());

    expect(result.isFailure).toBe(false);
    expect(result.instance).toBeNull();
  });
});
