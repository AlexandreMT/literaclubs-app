import { LibraryErrors, LibraryItem, NOTES_MAX_LENGTH, ReadingStatus, UpdateReadingNotes } from '../../../../index';
import { aBook, aReading } from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const READING_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MISSING_READING_ID = '88888888-8888-4888-8888-888888888888';
const NOW = new Date('2026-12-07T12:00:00.000Z');

describe('UpdateReadingNotes', () => {
  let repo: InMemoryLibraryItemRepository;
  let useCase: UpdateReadingNotes;

  beforeEach(() => {
    repo = new InMemoryLibraryItemRepository();
    useCase = new UpdateReadingNotes(repo, () => NOW);
  });

  test('saves, trims, and clears reading notes returning void', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [aReading({ id: READING_1, status: ReadingStatus.READING, startedOn: '2026-11-01' })],
      }),
    );
    await repo.create(book);

    const saved = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      notes: '  Favorite chapter 32  ',
    });
    expect(saved.isOk).toBe(true);
    expect(repo.only().readingById(READING_1)!.notes).toBe('Favorite chapter 32');

    const clearedWithBlank = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      notes: '   ',
    });
    expect(clearedWithBlank.isOk).toBe(true);
    expect(repo.only().readingById(READING_1)!.notes).toBeUndefined();

    await useCase.execute({ accountId: OWNER_ID, readingId: READING_1, notes: 'Re-added' });
    const clearedWithNull = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      notes: null,
    });
    expect(clearedWithNull.isOk).toBe(true);
    expect(repo.only().readingById(READING_1)!.notes).toBeUndefined();
  });

  test('rejects notes over NOTES_MAX_LENGTH, missing/unowned reading, and invalid ids', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [aReading({ id: READING_1, notes: 'Keep me' })],
      }),
    );
    await repo.create(book);

    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: READING_1, notes: 'a'.repeat(NOTES_MAX_LENGTH + 1) }))
        .errors,
    ).toEqual([LibraryErrors.NOTES_TOO_LONG]);
    expect(repo.only().readingById(READING_1)!.notes).toBe('Keep me');

    expect(
      (await useCase.execute({ accountId: OTHER_ACCOUNT_ID, readingId: READING_1, notes: 'Hijack' })).errors,
    ).toEqual([LibraryErrors.READING_NOT_FOUND]);
    expect(repo.only().readingById(READING_1)!.notes).toBe('Keep me');

    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: MISSING_READING_ID, notes: 'Missing' })).errors,
    ).toEqual([LibraryErrors.READING_NOT_FOUND]);
    expect((await useCase.execute({ accountId: 'bad', readingId: READING_1, notes: null })).errors).toEqual([
      'INVALID_ID',
    ]);
    expect((await useCase.execute({ accountId: OWNER_ID, readingId: '', notes: null })).errors).toEqual(['INVALID_ID']);
  });

  test('propagates repository save failures', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, readings: [aReading({ id: READING_1 })] }));
    await repo.create(book);

    repo.failOnSave = 'DB_ERROR';
    expect((await useCase.execute({ accountId: OWNER_ID, readingId: READING_1, notes: 'Note' })).errors).toEqual([
      'DB_ERROR',
    ]);
  });
});
