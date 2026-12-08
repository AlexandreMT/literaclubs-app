import { DeleteReading, DisplayedShelf, LibraryErrors, LibraryItem, ReadingStatus, Shelf } from '../../../../index';
import { aBook, aReading } from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const READING_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const READING_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MISSING_READING_ID = '88888888-8888-4888-8888-888888888888';
const NOW = new Date('2026-12-07T12:00:00.000Z');

describe('DeleteReading', () => {
  let repo: InMemoryLibraryItemRepository;
  let useCase: DeleteReading;

  beforeEach(() => {
    repo = new InMemoryLibraryItemRepository();
    useCase = new DeleteReading(repo, () => NOW);
  });

  test('deleting the only reading sends the book to A ler with undo: null', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        shelf: undefined,
        readings: [aReading({ id: READING_1, status: ReadingStatus.READING, startedOn: '2026-12-01' })],
      }),
    );
    await repo.create(book);

    const out = await useCase.execute({ accountId: OWNER_ID, readingId: READING_1 });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      bookId: book.id,
      displayedShelf: DisplayedShelf.TO_READ,
      undo: null,
    });
    expect(repo.only().readings).toHaveLength(0);
    expect(repo.only().shelf).toBe(Shelf.TO_READ);
    expect(repo.only().displayedShelf).toBe(DisplayedShelf.TO_READ);
  });

  test('deleting a reading keeps an existing shelf or remaining readings', async () => {
    const withShelf = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        shelf: Shelf.WISHLIST,
        readings: [aReading({ id: READING_1, status: ReadingStatus.FINISHED, finishedOn: '2019-05' })],
      }),
    );
    await repo.create(withShelf);

    const deletedShelved = await useCase.execute({ accountId: OWNER_ID, readingId: READING_1 });
    expect(deletedShelved.isOk).toBe(true);
    expect(deletedShelved.instance.displayedShelf).toBe(DisplayedShelf.WISHLIST);
    expect((await repo.findById(withShelf.id)).instance!.readings).toHaveLength(0);

    const withTwo = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: '22222222-2222-4222-8222-222222222229',
        readings: [
          aReading({ id: READING_1, status: ReadingStatus.FINISHED, finishedOn: '2025-04-10' }),
          aReading({ id: READING_2, status: ReadingStatus.READING, startedOn: '2026-12-01' }),
        ],
      }),
    );
    await repo.create(withTwo);

    const deletedOpen = await useCase.execute({ accountId: OWNER_ID, readingId: READING_2 });
    expect(deletedOpen.isOk).toBe(true);
    expect(deletedOpen.instance.displayedShelf).toBe(DisplayedShelf.FINISHED);
    const remaining = (await repo.findById(withTwo.id)).instance!;
    expect(remaining.readings).toHaveLength(1);
    expect(remaining.readingById(READING_1)).toBeDefined();
  });

  test('rejects missing/unowned reading, invalid ids, and propagates save errors', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, readings: [aReading({ id: READING_1 })] }));
    await repo.create(book);

    expect((await useCase.execute({ accountId: OTHER_ACCOUNT_ID, readingId: READING_1 })).errors).toEqual([
      LibraryErrors.READING_NOT_FOUND,
    ]);
    expect((await useCase.execute({ accountId: OWNER_ID, readingId: MISSING_READING_ID })).errors).toEqual([
      LibraryErrors.READING_NOT_FOUND,
    ]);
    expect((await useCase.execute({ accountId: 'bad', readingId: READING_1 })).errors).toEqual(['INVALID_ID']);
    expect((await useCase.execute({ accountId: OWNER_ID, readingId: '' })).errors).toEqual(['INVALID_ID']);
    expect(repo.only().readings).toHaveLength(1);

    repo.failOnSave = 'DB_ERROR';
    expect((await useCase.execute({ accountId: OWNER_ID, readingId: READING_1 })).errors).toEqual(['DB_ERROR']);
  });
});
