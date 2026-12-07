import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import {
  Author,
  CatalogErrors,
  Edition,
  ExternalProvider,
  Work,
} from '@literaclubs/catalog';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { AuthorPrisma } from '../../author.prisma';
import { EditionPrisma } from '../../edition.prisma';
import { WorkPrisma } from '../../work.prisma';

// Needs Postgres with the migrations applied. Every record gets a random id and a random title/name/ISBN, and the
// suite deletes only the ids it created.
// A valid ISBN-13 with random digits, so the test never meets a real stored book.
function randomIsbn13(): string {
  const body = `979${Math.floor(Math.random() * 1e9)
    .toString()
    .padStart(9, '0')}`;
  const sum = body
    .split('')
    .reduce(
      (total, digit, index) =>
        total + Number(digit) * (index % 2 === 0 ? 1 : 3),
      0,
    );
  return `${body}${(10 - (sum % 10)) % 10}`;
}

describe('catalog Prisma repositories (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let works: WorkPrisma;
  let editions: EditionPrisma;
  let authors: AuthorPrisma;
  const workIds: string[] = [];
  const authorIds: string[] = [];
  const editionIds: string[] = [];
  const tag = randomUUID().slice(0, 8).replace(/[0-9]/g, 'x');

  const newAuthor = async (name: string): Promise<Author> => {
    const author = Author.create({
      id: randomUUID(),
      name,
      source: { provider: 'manual' },
    });
    authorIds.push(author.id);
    expect((await authors.create(author)).isOk).toBe(true);
    return author;
  };

  const workProps = (
    title: string,
    authorIdList: string[],
    extra: Partial<Parameters<typeof Work.create>[0]> = {},
  ) => ({
    id: randomUUID(),
    title,
    authorIds: authorIdList,
    externalRefs: [],
    reviewStatus: 'unreviewed',
    source: { provider: 'manual' },
    ...extra,
  });

  const newWork = async (
    title: string,
    authorIdList: string[],
    extra: Partial<Parameters<typeof Work.create>[0]> = {},
  ): Promise<Work> => {
    const work = Work.create(workProps(title, authorIdList, extra));
    workIds.push(work.id);
    const result = await works.create(work);
    expect(result.errors).toBeFalsy();
    return work;
  };

  const editionProps = (
    workId: string,
    extra: Partial<Parameters<typeof Edition.create>[0]> = {},
  ) => ({
    id: randomUUID(),
    workId,
    title: `Edition ${tag}`,
    format: 'physical',
    reviewStatus: 'unreviewed',
    source: { provider: 'manual' },
    ...extra,
  });

  const newEdition = (
    workId: string,
    extra: Partial<Parameters<typeof Edition.create>[0]> = {},
  ): Edition => {
    const edition = Edition.create(editionProps(workId, extra));
    editionIds.push(edition.id);
    return edition;
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [WorkPrisma, EditionPrisma, AuthorPrisma],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    works = moduleRef.get(WorkPrisma);
    editions = moduleRef.get(EditionPrisma);
    authors = moduleRef.get(AuthorPrisma);
  });

  afterAll(async () => {
    await prisma.client.edition.deleteMany({
      where: { id: { in: editionIds } },
    });
    await prisma.client.work.deleteMany({ where: { id: { in: workIds } } });
    await prisma.client.author.deleteMany({ where: { id: { in: authorIds } } });
    await moduleRef.close();
  });

  test('work round-trips with ordered authors and external refs', async () => {
    const second = await newAuthor(`Zeta ${tag} Segundo`);
    const first = await newAuthor(`Alfa ${tag} Primeiro`);
    const work = await newWork(`Obra ${tag} Ordem`, [second.id, first.id], {
      originalLanguage: 'pt',
      externalRefs: [
        { provider: ExternalProvider.OPEN_LIBRARY, externalId: `OL${tag}W` },
        { provider: ExternalProvider.BRASIL_API, externalId: `ISBN${tag}` },
      ],
      source: { provider: 'open_library', externalId: `OL${tag}W` },
      createdBy: randomUUID(),
    });

    const stored = (await works.findById(work.id)).instance;
    expect(stored?.authorIds).toEqual([second.id, first.id]);
    expect(stored?.originalLanguage).toBe('pt');
    expect(stored?.createdBy).toBe(work.createdBy);
    expect(stored?.source).toEqual({
      provider: 'open_library',
      externalId: `OL${tag}W`,
    });
    expect(stored?.externalRefs).toHaveLength(2);
    expect(stored?.externalRefs).toEqual(
      expect.arrayContaining([
        { provider: ExternalProvider.OPEN_LIBRARY, externalId: `OL${tag}W` },
        { provider: ExternalProvider.BRASIL_API, externalId: `ISBN${tag}` },
      ]),
    );
  });

  test('update rewrites the default edition and the external refs', async () => {
    const author = await newAuthor(`Autor ${tag} Update`);
    const work = await newWork(`Obra ${tag} Update`, [author.id]);
    const edition = newEdition(work.id);
    expect((await editions.create(edition)).isOk).toBe(true);

    const changed = work
      .withDefaultEdition(edition.id)
      .instance.addExternalRef({
        provider: ExternalProvider.OPEN_LIBRARY,
        externalId: `OL${tag}U`,
      }).instance;
    expect((await works.update(changed)).errors).toBeFalsy();

    const stored = (await works.findById(work.id)).instance;
    expect(stored?.defaultEditionId).toBe(edition.id);
    expect(stored?.externalRefs).toEqual([
      { provider: ExternalProvider.OPEN_LIBRARY, externalId: `OL${tag}U` },
    ]);
    expect(stored?.authorIds).toEqual([author.id]);
  });

  test('findByExternalRef finds the work by provider + id', async () => {
    const author = await newAuthor(`Autor ${tag} Ref`);
    const work = await newWork(`Obra ${tag} Ref`, [author.id], {
      externalRefs: [
        { provider: ExternalProvider.OPEN_LIBRARY, externalId: `OL${tag}R` },
      ],
    });

    const found = await works.findByExternalRef({
      provider: ExternalProvider.OPEN_LIBRARY,
      externalId: `OL${tag}R`,
    });
    expect(found.instance?.id).toBe(work.id);
    const other = await works.findByExternalRef({
      provider: ExternalProvider.BRASIL_API,
      externalId: `OL${tag}R`,
    });
    expect(other.instance).toBeNull();
  });

  test('findByTitleAndFirstAuthor matches the author at position 0 only', async () => {
    const first = await newAuthor(`Primeira ${tag} Pessoa`);
    const second = await newAuthor(`Segunda ${tag} Pessoa`);
    const work = await newWork(`Titulo ${tag} Posicao`, [first.id, second.id]);
    const title = work.normalizedTitle;

    const byFirst = await works.findByTitleAndFirstAuthor(
      title,
      first.normalizedName,
    );
    expect(byFirst.instance?.id).toBe(work.id);
    const bySecond = await works.findByTitleAndFirstAuthor(
      title,
      second.normalizedName,
    );
    expect(bySecond.instance).toBeNull();
  });

  test('authors are found by normalized name', async () => {
    const author = await newAuthor(`Nome ${tag} Chave`);
    const found = await authors.findByNormalizedNames([
      author.normalizedName,
      'nobody-here',
    ]);
    expect(found.instance?.map((item) => item.id)).toEqual([author.id]);
    expect(found.instance?.[0].name).toBe(author.name);
  });

  test('edition round-trips publishedOn "2019-03" with month precision', async () => {
    const author = await newAuthor(`Autor ${tag} Data`);
    const work = await newWork(`Obra ${tag} Data`, [author.id]);
    const edition = newEdition(work.id, {
      subtitle: 'Sub',
      isbn13: undefined,
      publisherName: 'Editora',
      pageCount: 321,
      language: 'pt',
      publishedOn: '2019-03',
      coverUrl: 'https://example.com/cover.jpg',
      createdBy: randomUUID(),
    });
    expect((await editions.create(edition)).isOk).toBe(true);

    const stored = (await editions.findById(edition.id)).instance;
    expect(stored?.publishedOn).toBe('2019-03');
    expect(stored?.pageCount).toBe(321);
    expect(stored?.language).toBe('pt');
    expect(stored?.subtitle).toBe('Sub');
    expect(stored?.coverUrl).toBe('https://example.com/cover.jpg');
    expect(stored?.createdBy).toBe(edition.createdBy);

    const row = await prisma.client.edition.findUnique({
      where: { id: edition.id },
    });
    expect(row?.publishedOn?.toISOString().slice(0, 10)).toBe('2019-03-01');
    expect(row?.publishedOnPrecision).toBe('month');
  });

  test('an edition without a date reads back without one', async () => {
    const author = await newAuthor(`Autor ${tag} Sem Data`);
    const work = await newWork(`Obra ${tag} Sem Data`, [author.id]);
    const edition = newEdition(work.id);
    expect((await editions.create(edition)).isOk).toBe(true);
    const stored = (await editions.findById(edition.id)).instance;
    expect(stored?.publishedOn).toBeUndefined();
    expect((await editions.findById(randomUUID())).instance).toBeNull();
  });

  test('a second work with the same external ref fails with WORK_ALREADY_EXISTS', async () => {
    const author = await newAuthor(`Autor ${tag} Ref`);
    const refs = [
      { provider: ExternalProvider.OPEN_LIBRARY, externalId: `OL${tag}X` },
    ];
    await newWork(`Obra ${tag} Ref`, [author.id], { externalRefs: refs });
    const second = Work.create(
      workProps(`Obra ${tag} Ref 2`, [author.id], { externalRefs: refs }),
    );
    workIds.push(second.id);

    const result = await works.create(second);

    expect(result.errors).toEqual([CatalogErrors.WORK_ALREADY_EXISTS]);
    expect((await works.findById(second.id)).instance).toBeNull();
  });

  test('a second edition with the same isbn13 fails with EDITION_ALREADY_EXISTS', async () => {
    const author = await newAuthor(`Autor ${tag} Isbn`);
    const work = await newWork(`Obra ${tag} Isbn`, [author.id]);
    const isbn13 = randomIsbn13();
    const first = newEdition(work.id, { isbn13 });
    const second = newEdition(work.id, { isbn13 });
    expect((await editions.create(first)).isOk).toBe(true);
    const result = await editions.create(second);
    expect(result.isFailure).toBe(true);
    expect(result.errors).toEqual([CatalogErrors.EDITION_ALREADY_EXISTS]);
    expect((await editions.findByIsbn13(isbn13)).instance?.id).toBe(first.id);
  });

  test('a second edition with the same source ref fails with EDITION_ALREADY_EXISTS', async () => {
    const author = await newAuthor(`Autor ${tag} Source`);
    const work = await newWork(`Obra ${tag} Source`, [author.id]);
    const source = { provider: 'open_library', externalId: `OL${tag}M` };
    const first = newEdition(work.id, { source });
    const second = newEdition(work.id, { source });
    expect((await editions.create(first)).isOk).toBe(true);
    const result = await editions.create(second);
    expect(result.errors).toEqual([CatalogErrors.EDITION_ALREADY_EXISTS]);
    const found = await editions.findBySource({
      provider: ExternalProvider.OPEN_LIBRARY,
      externalId: `OL${tag}M`,
    });
    expect(found.instance?.id).toBe(first.id);
  });

  test('two manual editions (source id null) do not collide', async () => {
    const author = await newAuthor(`Autor ${tag} Manual`);
    const work = await newWork(`Obra ${tag} Manual`, [author.id]);
    expect((await editions.create(newEdition(work.id))).isOk).toBe(true);
    expect((await editions.create(newEdition(work.id))).isOk).toBe(true);
  });

  test('a unique violation inside a transaction can be recovered by re-reading after rollback', async () => {
    const author = await newAuthor(`Autor ${tag} Tx`);
    const work = await newWork(`Obra ${tag} Tx`, [author.id]);
    const source = { provider: 'open_library', externalId: `OL${tag}T` };
    const first = newEdition(work.id, { source });
    expect((await editions.create(first)).isOk).toBe(true);

    const second = newEdition(work.id, { source });
    await expect(
      prisma.runInTransaction(async (tx) => {
        const result = await editions.create(second, tx);
        if (result.isFailure) throw new Error(result.errors!.join());
      }),
    ).rejects.toThrow(CatalogErrors.EDITION_ALREADY_EXISTS);

    const found = await editions.findBySource({
      provider: ExternalProvider.OPEN_LIBRARY,
      externalId: `OL${tag}T`,
    });
    expect(found.instance?.id).toBe(first.id);
    expect((await editions.findById(second.id)).instance).toBeNull();
  });

  test('a write inside runInTransaction is rolled back when the operation throws', async () => {
    const author = await newAuthor(`Autor ${tag} Rollback`);
    const work = Work.create(workProps(`Obra ${tag} Rollback`, [author.id]));
    workIds.push(work.id);

    await expect(
      prisma.runInTransaction(async (tx) => {
        expect((await works.create(work, tx)).isOk).toBe(true);
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect((await works.findById(work.id)).instance).toBeNull();
  });
});
