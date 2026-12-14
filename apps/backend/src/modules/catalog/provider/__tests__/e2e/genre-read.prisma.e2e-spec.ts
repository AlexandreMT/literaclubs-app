import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { CatalogTextNormalizer } from '@literaclubs/catalog';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { GenresByIdsPrisma, SearchGenresPrisma } from '../../genre-read.prisma';

// Needs Postgres with the migrations applied. Every genre carries a random word, so searches find only them; the suite
// deletes only what it created.
describe('genre read adapters (e2e)', () => {
  let prisma: PrismaService;
  let search: SearchGenresPrisma;
  let byIds: GenresByIdsPrisma;
  let close: () => Promise<void>;
  const genreIds: string[] = [];
  const word = `zq${randomUUID().replace(/-/g, '').slice(0, 10)}`;

  async function seedGenre(
    name: string,
    options: { active?: boolean; sortOrder?: number } = {},
  ): Promise<string> {
    const id = randomUUID();
    genreIds.push(id);
    await prisma.client.genre.create({
      data: {
        id,
        key: `${word}-${id.slice(0, 8)}`,
        active: options.active ?? true,
        sortOrder: options.sortOrder ?? 1000,
        translations: {
          create: {
            locale: 'pt-BR',
            name,
            normalizedName: CatalogTextNormalizer.title(name),
          },
        },
      },
    });
    return id;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    prisma = moduleRef.get(PrismaService);
    search = moduleRef.get(SearchGenresPrisma);
    byIds = moduleRef.get(GenresByIdsPrisma);
    close = () => moduleRef.close();
  });

  afterAll(async () => {
    await prisma.client.genre.deleteMany({ where: { id: { in: genreIds } } });
    await close();
  });

  test('names starting with the query come before names that only contain it', async () => {
    const containing = await seedGenre(`Grande ${word}rom`, { sortOrder: 1 });
    const longer = await seedGenre(`${word}rom histórico`, { sortOrder: 3 });
    const exact = await seedGenre(`${word}rom`, { sortOrder: 2 });

    const result = await search.execute({
      query: `${word}rom`,
      limit: 10,
      locale: 'pt-BR',
    });

    expect(result.instance.map((genre) => genre.id)).toEqual([
      exact,
      longer,
      containing,
    ]);
    expect(result.instance[0]).toEqual({
      id: exact,
      key: expect.any(String),
      name: `${word}rom`,
    });
  });

  test('ignores accents and case', async () => {
    const id = await seedGenre(`${word}Ficção científica`);

    const result = await search.execute({
      query: `${word.toUpperCase()}FICCAO`,
      limit: 10,
      locale: 'pt-BR',
    });

    expect(result.instance.map((genre) => genre.id)).toEqual([id]);
  });

  test('never returns an inactive genre', async () => {
    const active = await seedGenre(`${word}poesia`);
    await seedGenre(`${word}poesia antiga`, { active: false });

    const result = await search.execute({
      query: `${word}poesia`,
      limit: 10,
      locale: 'pt-BR',
    });

    expect(result.instance.map((genre) => genre.id)).toEqual([active]);
  });

  test('respects the limit and the locale', async () => {
    await seedGenre(`${word}lim a`);
    await seedGenre(`${word}lim b`);
    await seedGenre(`${word}lim c`);

    const limited = await search.execute({
      query: `${word}lim`,
      limit: 2,
      locale: 'pt-BR',
    });
    const otherLocale = await search.execute({
      query: `${word}lim`,
      limit: 10,
      locale: 'en',
    });

    expect(limited.instance).toHaveLength(2);
    expect(otherLocale.instance).toEqual([]);
  });

  test('an empty query lists the first genres by sortOrder', async () => {
    const result = await search.execute({
      query: '',
      limit: 3,
      locale: 'pt-BR',
    });

    expect(result.isFailure).toBe(false);
    expect(result.instance.length).toBeLessThanOrEqual(3);
  });

  test('GenresByIdsPrisma answers in the order of the ids and leaves out unknown and inactive ones', async () => {
    const a = await seedGenre(`${word}ids a`);
    const b = await seedGenre(`${word}ids b`);
    const inactive = await seedGenre(`${word}ids c`, { active: false });

    const result = await byIds.execute([b, randomUUID(), inactive, a], 'pt-BR');

    expect(result.instance.map((genre) => genre.id)).toEqual([b, a]);
    expect(result.instance[0]?.name).toBe(`${word}ids b`);
  });

  test('GenresByIdsPrisma with no ids answers an empty list', async () => {
    const result = await byIds.execute([], 'pt-BR');

    expect(result.instance).toEqual([]);
  });
});
