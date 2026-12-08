import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import {
  LibraryItem,
  Quote,
  Reading,
  ReadingStatus,
  Shelf,
  Visibility,
} from '@literaclubs/library';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { LibraryItemPrisma } from '../../library-item.prisma';
import { QuotePrisma } from '../../quote.prisma';

// Needs Postgres with the migrations applied. Every record gets random UUIDs and the suite deletes only the ids it created.
describe('QuotePrisma repository (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let items: LibraryItemPrisma;
  let quotes: QuotePrisma;
  const itemIds: string[] = [];

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [LibraryItemPrisma, QuotePrisma],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    items = moduleRef.get(LibraryItemPrisma);
    quotes = moduleRef.get(QuotePrisma);
  });

  afterAll(async () => {
    await prisma.client.libraryItem.deleteMany({
      where: { id: { in: itemIds } },
    });
    await moduleRef.close();
  });

  test('save and findById round-trip live, edited, soft-deleted, and restored quotes', async () => {
    const accountId = randomUUID();
    const reading = Reading.create({
      id: randomUUID(),
      status: ReadingStatus.READING,
      startedOn: '2026-11-01',
      ratingVisibility: Visibility.PRIVATE,
    });
    const book = LibraryItem.create({
      id: randomUUID(),
      accountId,
      workId: randomUUID(),
      shelf: undefined,
      readings: [reading],
      createdAt: new Date('2026-11-01T10:00:00.000Z'),
      updatedAt: new Date('2026-11-01T10:00:00.000Z'),
    });
    itemIds.push(book.id);
    expect((await items.create(book)).isOk).toBe(true);

    const createdAt = new Date('2026-11-02T10:00:00.000Z');
    const quote = Quote.create({
      id: randomUUID(),
      accountId,
      libraryItemId: book.id,
      readingId: reading.id,
      text: 'Capitu tinha olhos de ressaca.',
      page: 64,
      visibility: Visibility.PRIVATE,
      createdAt,
      updatedAt: createdAt,
    });

    expect((await quotes.save(quote)).isOk).toBe(true);
    const loaded = (await quotes.findById(quote.id)).instance;
    expect(loaded).not.toBeNull();
    expect(loaded!.text).toBe('Capitu tinha olhos de ressaca.');
    expect(loaded!.readingId).toBe(reading.id);
    expect(loaded!.deletedAt).toBeNull();

    const editedAt = new Date('2026-11-03T10:00:00.000Z');
    const edited = loaded!.edit(
      {
        text: 'Olhos de cigana oblíqua.',
        page: 65,
        visibility: Visibility.PUBLIC,
      },
      editedAt,
    ).instance;
    expect((await quotes.save(edited)).isOk).toBe(true);

    const deletedAt = new Date('2026-11-04T10:00:00.000Z');
    const deleted = edited.softDelete(deletedAt).instance;
    expect((await quotes.save(deleted)).isOk).toBe(true);

    // findById MUST return soft-deleted quotes so RestoreQuote can restore them.
    const foundDeleted = (await quotes.findById(quote.id)).instance;
    expect(foundDeleted).not.toBeNull();
    expect(foundDeleted!.deletedAt).toEqual(deletedAt);
    expect(foundDeleted!.isDeleted).toBe(true);

    const restoredAt = new Date('2026-11-05T10:00:00.000Z');
    const restored = foundDeleted!.restore(restoredAt).instance;
    expect((await quotes.save(restored)).isOk).toBe(true);

    const foundRestored = (await quotes.findById(quote.id)).instance;
    expect(foundRestored!.deletedAt).toBeNull();
    expect(foundRestored!.text).toBe('Olhos de cigana oblíqua.');
    expect(foundRestored!.page).toBe(65);
    expect(foundRestored!.visibility).toBe(Visibility.PUBLIC);

    expect((await quotes.findById(randomUUID())).instance).toBeNull();
  });

  test('deleting a shelf book with a quote without readingId removes the quote', async () => {
    const book = LibraryItem.create({
      id: randomUUID(),
      accountId: randomUUID(),
      workId: randomUUID(),
      shelf: Shelf.TO_READ,
      readings: [],
      createdAt: new Date('2026-11-01T10:00:00.000Z'),
      updatedAt: new Date('2026-11-01T10:00:00.000Z'),
    });
    itemIds.push(book.id);
    expect((await items.create(book)).isOk).toBe(true);

    const now = new Date('2026-11-02T10:00:00.000Z');
    const quote = Quote.create({
      id: randomUUID(),
      accountId: book.accountId,
      libraryItemId: book.id,
      text: 'Shelf quote',
      page: 10,
      visibility: Visibility.PRIVATE,
      createdAt: now,
      updatedAt: now,
    });
    expect((await quotes.save(quote)).isOk).toBe(true);

    expect((await items.delete(book.id)).isOk).toBe(true);
    expect((await quotes.findById(quote.id)).instance).toBeNull();
  });
});
