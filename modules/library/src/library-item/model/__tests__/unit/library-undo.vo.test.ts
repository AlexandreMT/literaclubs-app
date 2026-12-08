import { LibraryErrors, LibraryUndo, ReadingStatus, Shelf, type LibraryUndoValue } from '../../../../index';

const READING_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('LibraryUndo', () => {
  test('creates restore_reading undo with progress and finishedOn', () => {
    const raw: LibraryUndoValue = {
      kind: 'restore_reading',
      readingId: READING_ID.toUpperCase(),
      status: ReadingStatus.FINISHED,
      progress: { kind: 'page', value: 250 },
      finishedOn: '2026-11-30',
    };

    const result = LibraryUndo.tryCreate(raw);
    expect(result.isOk).toBe(true);
    expect(result.instance.value).toEqual({
      kind: 'restore_reading',
      readingId: READING_ID,
      status: ReadingStatus.FINISHED,
      progress: { kind: 'page', value: 250 },
      finishedOn: '2026-11-30',
    });
  });

  test('creates restore_reading undo with null progress and null finishedOn', () => {
    const undo = LibraryUndo.create({
      kind: 'restore_reading',
      readingId: READING_ID,
      status: ReadingStatus.READING,
      progress: null,
      finishedOn: null,
    });

    expect(undo.value).toEqual({
      kind: 'restore_reading',
      readingId: READING_ID,
      status: ReadingStatus.READING,
      progress: null,
      finishedOn: null,
    });
  });

  test('creates remove_reading undo with shelf or null', () => {
    const withShelf = LibraryUndo.tryCreate({
      kind: 'remove_reading',
      readingId: READING_ID,
      shelf: Shelf.WISHLIST,
    });
    const withoutShelf = LibraryUndo.tryCreate({
      kind: 'remove_reading',
      readingId: READING_ID,
      shelf: null,
    });

    expect(withShelf.isOk).toBe(true);
    expect(withShelf.instance.value).toEqual({
      kind: 'remove_reading',
      readingId: READING_ID,
      shelf: Shelf.WISHLIST,
    });
    expect(withoutShelf.isOk).toBe(true);
    expect(withoutShelf.instance.value).toEqual({
      kind: 'remove_reading',
      readingId: READING_ID,
      shelf: null,
    });
  });

  test('creates restore_shelf undo with shelf or null', () => {
    const withShelf = LibraryUndo.tryCreate({ kind: 'restore_shelf', shelf: Shelf.TO_READ });
    const withoutShelf = LibraryUndo.tryCreate({ kind: 'restore_shelf', shelf: null });

    expect(withShelf.isOk).toBe(true);
    expect(withShelf.instance.value).toEqual({ kind: 'restore_shelf', shelf: Shelf.TO_READ });
    expect(withoutShelf.isOk).toBe(true);
    expect(withoutShelf.instance.value).toEqual({ kind: 'restore_shelf', shelf: null });
  });

  test.each([
    {},
    { kind: 'x' },
    { kind: 'restore_shelf', shelf: 'shelf' },
    { kind: 'restore_shelf' },
    { kind: 'restore_shelf', shelf: undefined },
    { kind: 'restore_shelf', shelf: null, extra: true },
    { kind: 'remove_reading', readingId: READING_ID },
    { kind: 'remove_reading', readingId: 123, shelf: null },
    { kind: 'remove_reading', readingId: '', shelf: null },
    { kind: 'remove_reading', readingId: 'not-a-uuid', shelf: null },
    { kind: 'remove_reading', readingId: READING_ID, shelf: 'reading' },
    { kind: 'remove_reading', readingId: READING_ID, shelf: null, extra: 1 },
    { kind: 'restore_reading', readingId: READING_ID, status: 'reading' },
    { kind: 'restore_reading', readingId: 'bad-id', status: 'reading', progress: null, finishedOn: null },
    { kind: 'restore_reading', readingId: '', status: 'reading', progress: null, finishedOn: null },
    { kind: 'restore_reading', readingId: READING_ID, status: 'unknown', progress: null, finishedOn: null },
    { kind: 'restore_reading', readingId: READING_ID, status: 'reading', progress: undefined, finishedOn: null },
    {
      kind: 'restore_reading',
      readingId: READING_ID,
      status: 'reading',
      progress: { kind: 'percent', value: 101 },
      finishedOn: null,
    },
    {
      kind: 'restore_reading',
      readingId: READING_ID,
      status: 'reading',
      progress: { kind: 'page', value: 10, extra: true },
      finishedOn: null,
    },
    { kind: 'restore_reading', readingId: READING_ID, status: 'reading', progress: null, finishedOn: undefined },
    { kind: 'restore_reading', readingId: READING_ID, status: 'reading', progress: null, finishedOn: '2026' },
    { kind: 'restore_reading', readingId: READING_ID, status: 'reading', progress: null, finishedOn: 'bad-date' },
    { kind: 'restore_reading', readingId: READING_ID, status: 'reading', progress: null, finishedOn: 2026 },
    {
      kind: 'restore_reading',
      readingId: READING_ID,
      status: 'reading',
      progress: null,
      finishedOn: null,
      extra: 'x',
    },
    'text',
    null,
    undefined,
    123,
    [],
  ])('undo %j is invalid', (raw) => {
    expect(LibraryUndo.tryCreate(raw).errors).toEqual([LibraryErrors.UNDO_INVALID]);
  });

  test('create throws when undo is invalid', () => {
    expect(() => LibraryUndo.create({ kind: 'x' } as unknown as LibraryUndoValue)).toThrow();
  });
});
