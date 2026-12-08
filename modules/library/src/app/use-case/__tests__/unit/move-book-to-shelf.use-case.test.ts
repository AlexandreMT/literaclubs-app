import { DisplayedShelf, LibraryErrors, LibraryItem, MoveBookToShelf, ReadingStatus, Shelf } from '../../../../index';
import { aBook, aReading } from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const MISSING_BOOK_ID = '88888888-8888-4888-8888-888888888888';
const NOW = new Date('2026-12-07T12:00:00.000Z');
const EARLIER = new Date('2026-12-01T10:00:00.000Z');

describe('MoveBookToShelf', () => {
  let repo: InMemoryLibraryItemRepository;
  let useCase: MoveBookToShelf;

  beforeEach(() => {
    repo = new InMemoryLibraryItemRepository();
    useCase = new MoveBookToShelf(repo, () => NOW);
  });

  test('moves a book between shelves and returns restore_shelf undo', async () => {
    const book = LibraryItem.create(
      aBook({ accountId: OWNER_ID, shelf: Shelf.TO_READ, readings: [], updatedAt: EARLIER }),
    );
    await repo.create(book);

    const out = await useCase.execute({ accountId: OWNER_ID, bookId: book.id, shelf: Shelf.WISHLIST });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      bookId: book.id,
      displayedShelf: DisplayedShelf.WISHLIST,
      undo: { kind: 'restore_shelf', shelf: Shelf.TO_READ },
    });
    const stored = repo.only();
    expect(stored.shelf).toBe(Shelf.WISHLIST);
    expect(stored.updatedAt).toEqual(NOW);
  });

  test('moves a finished book without a shelf to a shelf with null undo shelf', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        shelf: undefined,
        readings: [aReading({ status: ReadingStatus.FINISHED, finishedOn: '2026-11-20' })],
      }),
    );
    await repo.create(book);

    const out = await useCase.execute({ accountId: OWNER_ID, bookId: book.id, shelf: Shelf.TO_READ });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      bookId: book.id,
      displayedShelf: DisplayedShelf.TO_READ,
      undo: { kind: 'restore_shelf', shelf: null },
    });
    expect(repo.only().shelf).toBe(Shelf.TO_READ);
  });

  test('refuses moving to a shelf while an open reading exists', async () => {
    const readingBook = LibraryItem.create(
      aBook({ accountId: OWNER_ID, shelf: undefined, readings: [aReading({ status: ReadingStatus.READING })] }),
    );
    const pausedBook = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: '22222222-2222-4222-8222-222222222229',
        shelf: undefined,
        readings: [aReading({ status: ReadingStatus.PAUSED })],
      }),
    );
    expect((await repo.create(readingBook)).isOk).toBe(true);
    expect((await repo.create(pausedBook)).isOk).toBe(true);

    expect(
      (await useCase.execute({ accountId: OWNER_ID, bookId: readingBook.id, shelf: Shelf.TO_READ })).errors,
    ).toEqual([LibraryErrors.SHELF_WITH_OPEN_READING]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, bookId: pausedBook.id, shelf: Shelf.WISHLIST })).errors,
    ).toEqual([LibraryErrors.SHELF_WITH_OPEN_READING]);
    expect((await repo.findById(readingBook.id)).instance?.shelf).toBeUndefined();
    expect((await repo.findById(pausedBook.id)).instance?.shelf).toBeUndefined();
  });

  test('rejects invalid shelf values including undefined and reading', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.TO_READ, readings: [] }));
    await repo.create(book);

    expect(
      (await useCase.execute({ accountId: OWNER_ID, bookId: book.id, shelf: 'reading' as unknown as Shelf })).errors,
    ).toEqual([LibraryErrors.SHELF_INVALID]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, bookId: book.id, shelf: undefined as unknown as Shelf })).errors,
    ).toEqual([LibraryErrors.SHELF_INVALID]);
    expect(repo.only().shelf).toBe(Shelf.TO_READ);
  });

  test('missing or another account book fails BOOK_NOT_FOUND without mutating state', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.TO_READ, readings: [] }));
    await repo.create(book);

    expect(
      (await useCase.execute({ accountId: OTHER_ACCOUNT_ID, bookId: book.id, shelf: Shelf.WISHLIST })).errors,
    ).toEqual([LibraryErrors.BOOK_NOT_FOUND]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, bookId: MISSING_BOOK_ID, shelf: Shelf.WISHLIST })).errors,
    ).toEqual([LibraryErrors.BOOK_NOT_FOUND]);
    expect(repo.only().shelf).toBe(Shelf.TO_READ);
  });

  test('rejects invalid ids and propagates repository failures', async () => {
    expect((await useCase.execute({ accountId: 'bad', bookId: MISSING_BOOK_ID, shelf: Shelf.TO_READ })).errors).toEqual(
      ['INVALID_ID'],
    );
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: '', shelf: Shelf.TO_READ })).errors).toEqual([
      'INVALID_ID',
    ]);

    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.TO_READ, readings: [] }));
    await repo.create(book);
    repo.failOnSave = 'DB_ERROR';

    const saved = await useCase.execute({ accountId: OWNER_ID, bookId: book.id, shelf: Shelf.WISHLIST });
    expect(saved.errors).toEqual(['DB_ERROR']);
  });
});
