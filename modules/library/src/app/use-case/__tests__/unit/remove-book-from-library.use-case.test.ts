import { LibraryErrors, LibraryItem, RemoveBookFromLibrary, Shelf } from '../../../../index';
import { aBook } from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const MISSING_BOOK_ID = '88888888-8888-4888-8888-888888888888';

describe('RemoveBookFromLibrary', () => {
  let repo: InMemoryLibraryItemRepository;
  let useCase: RemoveBookFromLibrary;

  beforeEach(() => {
    repo = new InMemoryLibraryItemRepository();
    useCase = new RemoveBookFromLibrary(repo);
  });

  test('deletes a book owned by the account', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.TO_READ, readings: [] }));
    await repo.create(book);

    const out = await useCase.execute({ accountId: OWNER_ID, bookId: book.id });

    expect(out.isOk).toBe(true);
    expect(repo.all()).toEqual([]);
  });

  test('another account gets BOOK_NOT_FOUND and nothing is deleted', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.TO_READ, readings: [] }));
    await repo.create(book);

    const out = await useCase.execute({ accountId: OTHER_ACCOUNT_ID, bookId: book.id });

    expect(out.errors).toEqual([LibraryErrors.BOOK_NOT_FOUND]);
    expect(repo.all()).toHaveLength(1);
  });

  test('missing book gets BOOK_NOT_FOUND', async () => {
    const out = await useCase.execute({ accountId: OWNER_ID, bookId: MISSING_BOOK_ID });

    expect(out.errors).toEqual([LibraryErrors.BOOK_NOT_FOUND]);
  });

  test('invalid ids fail with INVALID_ID', async () => {
    expect((await useCase.execute({ accountId: 'bad', bookId: MISSING_BOOK_ID })).errors).toEqual(['INVALID_ID']);
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: '' })).errors).toEqual(['INVALID_ID']);
  });
});
