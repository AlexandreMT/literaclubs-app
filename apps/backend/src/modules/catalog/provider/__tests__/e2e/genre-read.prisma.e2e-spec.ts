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
    names: string | Record<string, string>,
    options: { active?: boolean; sortOrder?: number } = {},
  ): Promise<string> {
    const id = randomUUID();
    genreIds.push(id);
    const translations = typeof names === 'string' ? { 'pt-BR': names } : names;
    await prisma.client.genre.create({
      data: {
        id,
        key: `${word}-${id.slice(0, 8)}`,
        active: options.active ?? true,
        sortOrder: options.sortOrder ?? 1000,
        translations: {
          create: Object.entries(translations).map(([locale, name]) => ({
            locale,
            name,
            normalizedName: CatalogTextNormalizer.title(name),
          })),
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

  test('respects the limit', async () => {
    await seedGenre(`${word}lim a`);
    await seedGenre(`${word}lim b`);
    await seedGenre(`${word}lim c`);

    const limited = await search.execute({
      query: `${word}lim`,
      limit: 2,
      locale: 'pt-BR',
    });

    expect(limited.instance).toHaveLength(2);
  });

  test('multi-locale genre matches and returns the requested locale', async () => {
    const id = await seedGenre({
      'pt-BR': `${word}ptmulti`,
      en: `${word}enmulti`,
      es: `${word}esmulti`,
    });

    const inEn = await search.execute({
      query: `${word}enmulti`,
      limit: 10,
      locale: 'en',
    });
    const ptOnlyInEn = await search.execute({
      query: `${word}ptmulti`,
      limit: 10,
      locale: 'en',
    });
    const inEs = await search.execute({
      query: `${word}esmulti`,
      limit: 10,
      locale: 'es',
    });

    expect(inEn.instance).toEqual([
      { id, key: expect.any(String), name: `${word}enmulti` },
    ]);
    expect(ptOnlyInEn.instance).toEqual([]);
    expect(inEs.instance).toEqual([
      { id, key: expect.any(String), name: `${word}esmulti` },
    ]);
  });

  test('falls back in order locale -> en -> pt-BR in both SearchGenresPrisma and GenresByIdsPrisma', async () => {
    const ptOnlyId = await seedGenre({ 'pt-BR': `${word}fbpt` });
    const enAndPtId = await seedGenre({
      'pt-BR': `${word}fbentwo`,
      en: `${word}fbenglish`,
    });

    const searchPtFromEn = await search.execute({
      query: `${word}fbpt`,
      limit: 10,
      locale: 'en',
    });
    const searchEnFromEs = await search.execute({
      query: `${word}fbenglish`,
      limit: 10,
      locale: 'es',
    });
    const byIdsEn = await byIds.execute([ptOnlyId, enAndPtId], 'en');
    const byIdsEs = await byIds.execute([ptOnlyId, enAndPtId], 'es');

    expect(searchPtFromEn.instance.map((g) => g.name)).toEqual([`${word}fbpt`]);
    expect(searchEnFromEs.instance.map((g) => g.name)).toEqual([
      `${word}fbenglish`,
    ]);
    expect(byIdsEn.instance.map((g) => g.name)).toEqual([
      `${word}fbpt`,
      `${word}fbenglish`,
    ]);
    expect(byIdsEs.instance.map((g) => g.name)).toEqual([
      `${word}fbpt`,
      `${word}fbenglish`,
    ]);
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
