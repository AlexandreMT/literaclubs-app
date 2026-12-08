import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import {
  LibraryErrors,
  LibraryItem,
  Reading,
  ReadingProgressSource,
  ReadingStatus,
  Shelf,
  Visibility,
} from '@literaclubs/library';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { LibraryItemPrisma } from '../../library-item.prisma';

// Needs Postgres with the migrations applied. Every record gets random UUIDs and the suite deletes only the ids it created.
describe('LibraryItemPrisma repository (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repo: LibraryItemPrisma;
  const itemIds: string[] = [];

  const track = (item: LibraryItem): LibraryItem => {
    itemIds.push(item.id);
    return item;
  };

  const makeBook = (
    overrides: Partial<Parameters<typeof LibraryItem.create>[0]> = {},
  ): LibraryItem => {
    const now = new Date('2026-04-01T12:00:00.000Z');
    return LibraryItem.create({
      id: randomUUID(),
      accountId: randomUUID(),
      workId: randomUUID(),
      shelf: Shelf.TO_READ,
      readings: [],
      createdAt: now,
      updatedAt: now,
      ...overrides,
    });
  };

  const makeReading = (
    overrides: Partial<Parameters<typeof Reading.create>[0]> = {},
  ): Reading => {
    const now = new Date('2026-04-01T12:00:00.000Z');
    return Reading.create({
      id: randomUUID(),
      status: ReadingStatus.READING,
      startedOn: '2026-03-01',
      ratingVisibility: Visibility.PRIVATE,
      createdAt: now,
      updatedAt: now,
      statusChangedAt: now,
      ...overrides,
    });
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [LibraryItemPrisma],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repo = moduleRef.get(LibraryItemPrisma);
  });

  afterAll(async () => {
    await prisma.client.libraryItem.deleteMany({
      where: { id: { in: itemIds } },
    });
    await moduleRef.close();
  });

  test('create, load and save round-trip a book with month and day dates', async () => {
    const preferredEditionId = randomUUID();
    const clubId = randomUUID();
    const clubReadingId = randomUUID();
    const book = track(
      makeBook({
        shelf: Shelf.WISHLIST,
        preferredEditionId,
      }),
    );

    const created = await repo.create(book);
    expect(created.errors).toBeFalsy();

    const byId = await repo.findById(book.id);
    expect(byId.errors).toBeFalsy();
    expect(byId.instance?.id).toBe(book.id);
    expect(byId.instance?.accountId).toBe(book.accountId);
    expect(byId.instance?.workId).toBe(book.workId);
    expect(byId.instance?.shelf).toBe(Shelf.WISHLIST);
    expect(byId.instance?.preferredEditionId).toBe(preferredEditionId);
    expect(byId.instance?.readings).toEqual([]);

    const byPair = await repo.findByAccountAndWork(book.accountId, book.workId);
    expect(byPair.instance?.id).toBe(book.id);

    const readingId = randomUUID();
    const startedAt = new Date('2026-04-02T10:00:00.000Z');
    const readingEditionId = randomUUID();
    const started = book.startReading(
      {
        readingId,
        startedOn: '2026-03',
        editionId: readingEditionId,
        totalPages: 320,
        clubId,
        clubReadingId,
      },
      startedAt,
    ).instance.book;
    const withProgress = started.updateProgress(
      readingId,
      { kind: 'page', value: 120 },
      new Date('2026-04-03T10:00:00.000Z'),
      '2026-04-03',
    ).instance;
    expect((await repo.save(withProgress)).errors).toBeFalsy();

    const byReading = await repo.findByReadingId(readingId);
    expect(byReading.instance?.id).toBe(book.id);
    expect(byReading.instance?.shelf).toBeUndefined();
    const storedReading = byReading.instance?.readingById(readingId);
    expect(storedReading?.startedOn).toBe('2026-03');
    expect(storedReading?.progress).toEqual({ kind: 'page', value: 120 });
    expect(storedReading?.totalPages).toBe(320);
    expect(storedReading?.editionId).toBe(readingEditionId);
    expect(storedReading?.clubId).toBe(clubId);
    expect(storedReading?.clubReadingId).toBe(clubReadingId);

    const rawRow = await prisma.client.reading.findUnique({
      where: { id: readingId },
    });
    expect(rawRow?.startedOn?.toISOString().slice(0, 10)).toBe('2026-03-01');
    expect(rawRow?.startedOnPrecision).toBe('month');

    const finishedAt = new Date('2026-04-15T18:30:00.000Z');
    const finished = withProgress.changeStatus(
      readingId,
      { status: ReadingStatus.FINISHED, finishedOn: '2026-04-15' },
      finishedAt,
      '2026-04-15',
    ).instance.book;
    const newEditionId = randomUUID();
    const editedEdition = finished.editReading(
      readingId,
      { editionId: newEditionId },
      finishedAt,
      '2026-04-15',
    ).instance;
    const rated = editedEdition
      .rate(readingId, 5, Visibility.PUBLIC, finishedAt)
      .instance.updateNotes(
        readingId,
        'Excelente leitura.',
        finishedAt,
      ).instance;
    const pastAt = new Date('2026-04-16T08:00:00.000Z');
    const pastId = randomUUID();
    const withPast = rated.recordPastReading(
      { readingId: pastId },
      pastAt,
    ).instance;
    expect((await repo.save(withPast)).errors).toBeFalsy();

    const reloaded = (await repo.findById(book.id)).instance;
    expect(reloaded?.preferredEditionId).toBe(newEditionId);
    expect(reloaded?.updatedAt.toISOString()).toBe(pastAt.toISOString());
    expect(reloaded?.readings).toHaveLength(2);
    const reloadedMain = reloaded?.readingById(readingId);
    expect(reloadedMain?.status).toBe(ReadingStatus.FINISHED);
    expect(reloadedMain?.editionId).toBe(newEditionId);
    expect(reloadedMain?.startedOn).toBe('2026-03');
    expect(reloadedMain?.finishedOn).toBe('2026-04-15');
    expect(reloadedMain?.progress).toEqual({ kind: 'page', value: 320 });
    expect(reloadedMain?.rating).toBe(5);
    expect(reloadedMain?.ratingVisibility).toBe(Visibility.PUBLIC);
    expect(reloadedMain?.notes).toBe('Excelente leitura.');
    expect(reloadedMain?.createdAt.toISOString()).toBe(startedAt.toISOString());
    expect(reloadedMain?.updatedAt.toISOString()).toBe(
      finishedAt.toISOString(),
    );
    expect(reloadedMain?.statusChangedAt.toISOString()).toBe(
      finishedAt.toISOString(),
    );

    const reloadedPast = reloaded?.readingById(pastId);
    expect(reloadedPast?.isUndated).toBe(true);
    expect(reloadedPast?.status).toBe(ReadingStatus.FINISHED);

    const rawFinished = await prisma.client.reading.findUnique({
      where: { id: readingId },
    });
    expect(rawFinished?.finishedOn?.toISOString().slice(0, 10)).toBe(
      '2026-04-15',
    );
    expect(rawFinished?.finishedOnPrecision).toBe('day');

    expect((await repo.findById(randomUUID())).instance).toBeNull();
    expect((await repo.findByReadingId(randomUUID())).instance).toBeNull();
  });

  test('save deletes readings that left the aggregate and sets quote readingId to null', async () => {
    const first = makeReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2025-01-01',
      finishedOn: '2025-01-20',
    });
    const second = makeReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2026-01-01',
      finishedOn: '2026-01-20',
    });
    const book = track(
      makeBook({
        shelf: undefined,
        readings: [first, second],
      }),
    );
    expect((await repo.create(book)).isOk).toBe(true);

    const quoteId = randomUUID();
    await prisma.client.quote.create({
      data: {
        id: quoteId,
        accountId: book.accountId,
        libraryItemId: book.id,
        readingId: first.id,
        text: 'Uma frase marcante.',
        page: 12,
      },
    });

    const withoutFirst = book.deleteReading(
      first.id,
      new Date('2026-04-02T00:00:00.000Z'),
    ).instance;
    expect((await repo.save(withoutFirst)).errors).toBeFalsy();

    const stored = (await repo.findById(book.id)).instance;
    expect(stored?.readings.map((r) => r.id)).toEqual([second.id]);

    const quoteRow = await prisma.client.quote.findUnique({
      where: { id: quoteId },
    });
    expect(quoteRow).not.toBeNull();
    expect(quoteRow?.readingId).toBeNull();

    const emptyReadings = withoutFirst.deleteReading(
      second.id,
      new Date('2026-04-03T00:00:00.000Z'),
    ).instance;
    expect((await repo.save(emptyReadings)).errors).toBeFalsy();

    const storedAfterAllDeleted = (await repo.findById(book.id)).instance;
    expect(storedAfterAllDeleted?.shelf).toBe(Shelf.TO_READ);
    expect(storedAfterAllDeleted?.readings).toEqual([]);
    expect(
      await prisma.client.reading.count({ where: { libraryItemId: book.id } }),
    ).toBe(0);
  });

  test('save closes one reading and opens another in one transaction without tripping the partial index', async () => {
    const first = makeReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2026-01',
      finishedOn: '2026-01',
    });
    const second = makeReading({
      status: ReadingStatus.READING,
      startedOn: '2026-02-01',
    });
    const book = track(
      makeBook({
        shelf: undefined,
        readings: [first, second],
      }),
    );
    expect((await repo.create(book)).isOk).toBe(true);

    const reopenedFirst = Reading.create({
      ...first.props,
      status: ReadingStatus.READING,
      finishedOn: undefined,
      statusChangedAt: new Date('2026-04-05T00:00:00.000Z'),
      updatedAt: new Date('2026-04-05T00:00:00.000Z'),
    });
    const closedSecondResult = second.cloneWith({
      status: ReadingStatus.FINISHED,
      finishedOn: '2026-02-10',
      statusChangedAt: new Date('2026-04-05T00:00:00.000Z'),
      updatedAt: new Date('2026-04-05T00:00:00.000Z'),
    });
    expect(closedSecondResult.errors).toBeFalsy();
    const swappedResult = book.cloneWith({
      readings: [reopenedFirst, closedSecondResult.instance],
      updatedAt: new Date('2026-04-05T00:00:00.000Z'),
    });
    expect(swappedResult.errors).toBeFalsy();

    const saved = await repo.save(swappedResult.instance);
    expect(saved.errors).toBeFalsy();

    const reloaded = (await repo.findById(book.id)).instance;
    expect(reloaded?.openReading?.id).toBe(first.id);
    expect(reloaded?.readingById(second.id)?.status).toBe(
      ReadingStatus.FINISHED,
    );
  });

  test('the same account and work twice fails BOOK_ALREADY_IN_LIBRARY', async () => {
    const first = track(makeBook());
    const duplicate = track(
      makeBook({
        accountId: first.accountId,
        workId: first.workId,
      }),
    );

    expect((await repo.create(first)).isOk).toBe(true);
    const result = await repo.create(duplicate);

    expect(result.isFailure).toBe(true);
    expect(result.errors).toEqual([LibraryErrors.BOOK_ALREADY_IN_LIBRARY]);
    expect((await repo.findById(duplicate.id)).instance).toBeNull();
  });

  test('two open readings written behind the aggregate fail OPEN_READING_EXISTS', async () => {
    const base = track(makeBook({ shelf: Shelf.TO_READ, readings: [] }));
    expect((await repo.create(base)).isOk).toBe(true);

    const now = new Date('2026-04-05T10:00:00.000Z');
    const a = base.startReading(
      { readingId: randomUUID(), startedOn: '2026-04-01' },
      now,
    ).instance.book;
    const b = base.startReading(
      { readingId: randomUUID(), startedOn: '2026-04-02' },
      now,
    ).instance.book;

    const results = await Promise.all([repo.save(a), repo.save(b)]);

    expect(results.filter((r) => r.isFailure).map((r) => r.errors)).toEqual([
      [LibraryErrors.OPEN_READING_EXISTS],
    ]);
    expect(
      await prisma.client.reading.count({
        where: {
          libraryItemId: base.id,
          status: { in: [ReadingStatus.READING, ReadingStatus.PAUSED] },
        },
      }),
    ).toBe(1);
  });

  test('a paused reading also conflicts on reading_one_open_per_item with OPEN_READING_EXISTS', async () => {
    const open = makeReading({
      status: ReadingStatus.READING,
      startedOn: '2026-04-01',
    });
    const book = track(makeBook({ shelf: undefined, readings: [open] }));
    expect((await repo.create(book)).isOk).toBe(true);

    const paused = makeReading({
      status: ReadingStatus.PAUSED,
      startedOn: '2026-04-02',
    });
    const conflicting = book.cloneWith({ readings: [paused] }).instance;

    const result = await repo.save(conflicting);
    expect(result.isFailure).toBe(true);
    expect(result.errors).toEqual([LibraryErrors.OPEN_READING_EXISTS]);
  });

  test('an unexpected P2002 (such as duplicate id) is not misclassified', async () => {
    const first = track(makeBook());
    expect((await repo.create(first)).isOk).toBe(true);

    const sameIdOtherWork = makeBook({ id: first.id });
    const result = await repo.create(sameIdOtherWork);

    expect(result.isFailure).toBe(true);
    expect(result.errors).not.toEqual([LibraryErrors.BOOK_ALREADY_IN_LIBRARY]);
    expect(result.errors).not.toEqual([LibraryErrors.OPEN_READING_EXISTS]);
  });

  test('deleting a book deletes its readings and quotes', async () => {
    const reading = makeReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2026-01-01',
      finishedOn: '2026-01-15',
    });
    const book = track(makeBook({ shelf: undefined, readings: [reading] }));
    expect((await repo.create(book)).isOk).toBe(true);

    const quoteId = randomUUID();
    await prisma.client.quote.create({
      data: {
        id: quoteId,
        accountId: book.accountId,
        libraryItemId: book.id,
        readingId: reading.id,
        text: 'Para apagar junto com o livro.',
        page: 42,
      },
    });

    const deleted = await repo.delete(book.id);
    expect(deleted.errors).toBeFalsy();
    expect((await repo.findById(book.id)).instance).toBeNull();
    expect(
      await prisma.client.reading.count({ where: { libraryItemId: book.id } }),
    ).toBe(0);
    expect(
      await prisma.client.quote.count({ where: { libraryItemId: book.id } }),
    ).toBe(0);
  });

  test('writes inside runInTransaction roll back when the transaction throws', async () => {
    const uncreated = track(makeBook());
    await expect(
      prisma.runInTransaction(async (tx) => {
        expect((await repo.create(uncreated, tx)).isOk).toBe(true);
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect((await repo.findById(uncreated.id)).instance).toBeNull();

    const existing = track(makeBook({ shelf: Shelf.TO_READ }));
    expect((await repo.create(existing)).isOk).toBe(true);
    const moved = existing.moveToShelf(
      Shelf.WISHLIST,
      new Date('2026-04-06T00:00:00.000Z'),
    ).instance.book;

    await expect(
      prisma.runInTransaction(async (tx) => {
        expect((await repo.save(moved, tx)).isOk).toBe(true);
        throw new Error('boom-save');
      }),
    ).rejects.toThrow('boom-save');

    const persisted = (await repo.findById(existing.id)).instance;
    expect(persisted?.shelf).toBe(Shelf.TO_READ);
  });

  test('save persists pendingProgressEntries in the same transaction, reloads cleanly, and cascades on reading/book delete', async () => {
    const reading = makeReading({
      status: ReadingStatus.READING,
      startedOn: '2026-04-01',
      totalPages: 300,
    });
    const book = track(makeBook({ shelf: undefined, readings: [reading] }));
    expect((await repo.create(book)).isOk).toBe(true);

    const t1 = new Date('2026-04-02T01:30:00.000Z');
    const updated = book.updateProgress(
      reading.id,
      { kind: 'page', value: 90 },
      t1,
      '2026-04-01',
    ).instance;
    expect((await repo.save(updated)).errors).toBeFalsy();

    // Reloaded aggregate carries no pending entries
    const reloaded = (await repo.findById(book.id)).instance!;
    expect(reloaded.pendingProgressEntries).toEqual([]);

    const rowsAfterUpdate = await prisma.client.readingProgressEntry.findMany({
      where: { readingId: reading.id },
      orderBy: { recordedAt: 'asc' },
    });
    expect(rowsAfterUpdate).toHaveLength(1);
    expect(rowsAfterUpdate[0]).toMatchObject({
      readingId: reading.id,
      accountId: book.accountId,
      progressKind: 'page',
      progressValue: 90,
      totalPages: 300,
      source: ReadingProgressSource.UPDATE,
      recordedAt: t1,
    });
    expect(rowsAfterUpdate[0]!.localDate.toISOString().slice(0, 10)).toBe(
      '2026-04-01',
    );

    // Deleting the reading cascades and deletes its progress history
    const withoutReading = reloaded.deleteReading(
      reading.id,
      new Date('2026-04-03T10:00:00.000Z'),
    ).instance;
    expect((await repo.save(withoutReading)).errors).toBeFalsy();
    expect(
      await prisma.client.readingProgressEntry.count({
        where: { readingId: reading.id },
      }),
    ).toBe(0);
  });

  test('pendingProgressEntries roll back with the reading when the transaction fails', async () => {
    const reading = makeReading({
      status: ReadingStatus.READING,
      startedOn: '2026-04-01',
      totalPages: 240,
    });
    const book = track(makeBook({ shelf: undefined, readings: [reading] }));
    expect((await repo.create(book)).isOk).toBe(true);

    const updated = book.updateProgress(
      reading.id,
      { kind: 'page', value: 60 },
      new Date('2026-04-02T12:00:00.000Z'),
      '2026-04-02',
    ).instance;

    await expect(
      prisma.runInTransaction(async (tx) => {
        expect((await repo.save(updated, tx)).isOk).toBe(true);
        throw new Error('boom-progress');
      }),
    ).rejects.toThrow('boom-progress');

    expect(
      await prisma.client.readingProgressEntry.count({
        where: { readingId: reading.id },
      }),
    ).toBe(0);
    expect(
      (await repo.findById(book.id)).instance?.readingById(reading.id)
        ?.progress,
    ).toBeUndefined();
  });
});
