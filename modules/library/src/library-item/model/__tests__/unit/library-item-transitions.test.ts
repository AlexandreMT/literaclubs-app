import {
  DisplayedShelf,
  LibraryErrors,
  LibraryItem,
  LibraryUndo,
  ReadingStatus,
  Shelf,
  Visibility,
} from '../../../../index';
import {
  DEFAULT_CLUB_ID,
  DEFAULT_CLUB_READING_ID,
  DEFAULT_EDITION_ID,
  aBook,
  aReading,
} from '../mock/library-item.mock';

const NOW = new Date('2026-12-07T12:00:00.000Z');
const LOCAL_DATE = '2026-12-07';
const EARLIER = new Date('2026-01-01T00:00:00.000Z');
const READING_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const READING_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const READING_9 = '99999999-9999-4999-8999-999999999999';
const EDITION_B = '66666666-6666-4666-8666-666666666666';

describe('LibraryItem shelf and starting transitions', () => {
  test('moves between shelves, updates updatedAt, and produces restore_shelf undo', () => {
    const book = LibraryItem.create(aBook({ shelf: Shelf.TO_READ, readings: [], updatedAt: EARLIER }));

    const moved = book.moveToShelf(Shelf.WISHLIST, NOW);
    expect(moved.isOk).toBe(true);
    expect(moved.instance.book.shelf).toBe(Shelf.WISHLIST);
    expect(moved.instance.book.displayedShelf).toBe(DisplayedShelf.WISHLIST);
    expect(moved.instance.book.updatedAt).toEqual(NOW);
    expect(moved.instance.undo).toEqual({ kind: 'restore_shelf', shelf: Shelf.TO_READ });
  });

  test('moves a finished book with no shelf to a shelf with null undo shelf', () => {
    const book = LibraryItem.create(aBook({ shelf: undefined, readings: [aReading({ id: READING_1 })] }));

    const moved = book.moveToShelf(Shelf.TO_READ, NOW);
    expect(moved.isOk).toBe(true);
    expect(moved.instance.book.displayedShelf).toBe(DisplayedShelf.TO_READ);
    expect(moved.instance.undo).toEqual({ kind: 'restore_shelf', shelf: null });
  });

  test('moveToShelf fails SHELF_WITH_OPEN_READING and SHELF_INVALID', () => {
    const withOpen = LibraryItem.create(aBook({ readings: [aReading({ status: ReadingStatus.READING })] }));
    const onShelf = LibraryItem.create(aBook({ shelf: Shelf.TO_READ, readings: [] }));

    expect(withOpen.moveToShelf(Shelf.TO_READ, NOW).errors).toEqual([LibraryErrors.SHELF_WITH_OPEN_READING]);
    expect(onShelf.moveToShelf('invalid' as Shelf, NOW).errors).toEqual([LibraryErrors.SHELF_INVALID]);
  });

  test('starts a reading from a shelf, clears shelf, sets fields and returns remove_reading undo', () => {
    const book = LibraryItem.create(aBook({ shelf: Shelf.WISHLIST, readings: [], updatedAt: EARLIER }));

    const started = book.startReading(
      {
        readingId: READING_9,
        startedOn: '2026-12-07',
        editionId: DEFAULT_EDITION_ID,
        totalPages: 320,
        clubId: DEFAULT_CLUB_ID,
        clubReadingId: DEFAULT_CLUB_READING_ID,
      },
      NOW,
    );

    expect(started.isOk).toBe(true);
    const { book: next, undo } = started.instance;
    expect(next.shelf).toBeUndefined();
    expect(next.displayedShelf).toBe(DisplayedShelf.READING);
    expect(next.updatedAt).toEqual(NOW);
    const reading = next.readingById(READING_9)!;
    expect(reading.status).toBe(ReadingStatus.READING);
    expect(reading.startedOn).toBe('2026-12-07');
    expect(reading.editionId).toBe(DEFAULT_EDITION_ID);
    expect(reading.totalPages).toBe(320);
    expect(reading.clubId).toBe(DEFAULT_CLUB_ID);
    expect(reading.clubReadingId).toBe(DEFAULT_CLUB_READING_ID);
    expect(reading.createdAt).toEqual(NOW);
    expect(reading.updatedAt).toEqual(NOW);
    expect(reading.statusChangedAt).toEqual(NOW);
    expect(undo).toEqual({ kind: 'remove_reading', readingId: READING_9, shelf: Shelf.WISHLIST });
  });

  test('startReading fails on open reading, future date, overlap, club mismatch, or empty id', () => {
    const withOpen = LibraryItem.create(aBook({ readings: [aReading({ status: ReadingStatus.PAUSED })] }));
    expect(withOpen.startReading({ readingId: READING_9, startedOn: '2026-12-07' }, NOW).errors).toEqual([
      LibraryErrors.OPEN_READING_EXISTS,
    ]);

    const onShelf = LibraryItem.create(aBook({ shelf: Shelf.TO_READ, readings: [] }));
    expect(onShelf.startReading({ readingId: READING_9, startedOn: '2026-12-09' }, NOW).errors).toEqual([
      LibraryErrors.READING_DATE_IN_FUTURE,
    ]);
    expect(onShelf.startReading({ readingId: READING_9, startedOn: '2026' }, NOW).errors).toEqual([
      LibraryErrors.READING_DATE_PRECISION_INVALID,
    ]);
    expect(onShelf.startReading({ readingId: '', startedOn: '2026-12-07' }, NOW).errors).toEqual(['INVALID_ID']);
    expect(
      onShelf.startReading({ readingId: READING_9, startedOn: '2026-12-07', clubId: DEFAULT_CLUB_ID }, NOW).errors,
    ).toEqual([LibraryErrors.CLUB_LINK_INVALID]);

    const withFinished = LibraryItem.create(
      aBook({
        readings: [aReading({ status: ReadingStatus.FINISHED, startedOn: '2026-11-01', finishedOn: '2026-11-20' })],
      }),
    );
    expect(withFinished.startReading({ readingId: READING_9, startedOn: '2026-11-10' }, NOW).errors).toEqual([
      LibraryErrors.READING_OVERLAP,
    ]);
  });

  test('markRead creates a dated or undated finished reading, clears shelf, and returns remove_reading undo', () => {
    const book = LibraryItem.create(aBook({ shelf: Shelf.TO_READ, readings: [] }));

    const dated = book.markRead({ readingId: READING_1, finishedOn: '2026-12-01' }, NOW);
    expect(dated.isOk).toBe(true);
    expect(dated.instance.book.shelf).toBeUndefined();
    expect(dated.instance.book.displayedShelf).toBe(DisplayedShelf.FINISHED);
    expect(dated.instance.book.readingById(READING_1)!.finishedOn).toBe('2026-12-01');
    expect(dated.instance.book.readingById(READING_1)!.isUndated).toBe(false);
    expect(dated.instance.undo).toEqual({ kind: 'remove_reading', readingId: READING_1, shelf: Shelf.TO_READ });

    const undated = book.markRead({ readingId: READING_2 }, NOW);
    expect(undated.isOk).toBe(true);
    expect(undated.instance.book.readingById(READING_2)!.isUndated).toBe(true);
    expect(undated.instance.book.readingById(READING_2)!.status).toBe(ReadingStatus.FINISHED);
  });

  test('markRead fails OPEN_READING_EXISTS, READING_DATE_IN_FUTURE, and INVALID_ID', () => {
    const withOpen = LibraryItem.create(aBook({ readings: [aReading({ status: ReadingStatus.READING })] }));
    expect(withOpen.markRead({ readingId: READING_1, finishedOn: '2026-12-07' }, NOW).errors).toEqual([
      LibraryErrors.OPEN_READING_EXISTS,
    ]);

    const onShelf = LibraryItem.create(aBook({ shelf: Shelf.WISHLIST, readings: [] }));
    expect(onShelf.markRead({ readingId: READING_1, finishedOn: '2026-12-09' }, NOW).errors).toEqual([
      LibraryErrors.READING_DATE_IN_FUTURE,
    ]);
    expect(onShelf.markRead({ readingId: '' }, NOW).errors).toEqual(['INVALID_ID']);
  });
});

describe('LibraryItem changeStatus transitions', () => {
  test('finishing without total pages sets 100 percent', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [aReading({ id: READING_1, status: ReadingStatus.READING, startedOn: '2026-11-01' })],
      }),
    );

    const { book: done, undo } = book.changeStatus(
      READING_1,
      { status: ReadingStatus.FINISHED, finishedOn: '2026-12-01' },
      NOW,
      LOCAL_DATE,
    ).instance;

    expect(done.readingById(READING_1)!.progress).toEqual({ kind: 'percent', value: 100 });
    expect(done.readingById(READING_1)!.finishedOn).toBe('2026-12-01');
    expect(done.readingById(READING_1)!.statusChangedAt).toEqual(NOW);
    expect(done.updatedAt).toEqual(NOW);
    expect(undo).toEqual({
      kind: 'restore_reading',
      readingId: READING_1,
      status: ReadingStatus.READING,
      progress: null,
      finishedOn: null,
    });
  });

  test('finishing with total pages sets page progress to totalPages', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 320,
            progress: { kind: 'page', value: 150 },
          }),
        ],
      }),
    );

    const { book: done, undo } = book.changeStatus(
      READING_1,
      { status: ReadingStatus.FINISHED, finishedOn: '2026-12-01' },
      NOW,
      LOCAL_DATE,
    ).instance;

    expect(done.readingById(READING_1)!.progress).toEqual({ kind: 'page', value: 320 });
    expect(undo).toEqual({
      kind: 'restore_reading',
      readingId: READING_1,
      status: ReadingStatus.READING,
      progress: { kind: 'page', value: 150 },
      finishedOn: null,
    });
  });

  test('pausing, resuming, abandoning, and reopening keep progress and handle finishedOn', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 200,
            progress: { kind: 'page', value: 80 },
            statusChangedAt: EARLIER,
          }),
        ],
      }),
    );

    const paused = book.changeStatus(READING_1, { status: ReadingStatus.PAUSED }, NOW, LOCAL_DATE).instance;
    expect(paused.book.displayedShelf).toBe(DisplayedShelf.PAUSED);
    expect(paused.book.readingById(READING_1)!.progress).toEqual({ kind: 'page', value: 80 });
    expect(paused.book.readingById(READING_1)!.statusChangedAt).toEqual(NOW);

    const finished = paused.book.changeStatus(
      READING_1,
      { status: ReadingStatus.FINISHED, finishedOn: '2026-12-01' },
      NOW,
      LOCAL_DATE,
    ).instance;
    const reopened = finished.book.changeStatus(READING_1, { status: ReadingStatus.READING }, NOW, LOCAL_DATE).instance;
    expect(reopened.book.readingById(READING_1)!.status).toBe(ReadingStatus.READING);
    expect(reopened.book.readingById(READING_1)!.finishedOn).toBeUndefined();
    expect(reopened.undo).toEqual({
      kind: 'restore_reading',
      readingId: READING_1,
      status: ReadingStatus.FINISHED,
      progress: { kind: 'page', value: 200 },
      finishedOn: '2026-12-01',
    });

    const abandoned = reopened.book.changeStatus(
      READING_1,
      { status: ReadingStatus.ABANDONED },
      NOW,
      LOCAL_DATE,
    ).instance;
    expect(abandoned.book.displayedShelf).toBe(DisplayedShelf.ABANDONED);
    expect(abandoned.book.readingById(READING_1)!.finishedOn).toBeUndefined();
  });

  test('changeStatus rejects unknown reading, invalid status, missing finish date, future date, and reopen with open reading', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.FINISHED,
            startedOn: '2026-01-01',
            finishedOn: '2026-01-20',
          }),
          aReading({
            id: READING_2,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
          }),
        ],
      }),
    );

    expect(book.changeStatus(READING_9, { status: ReadingStatus.PAUSED }, NOW, LOCAL_DATE).errors).toEqual([
      LibraryErrors.READING_NOT_FOUND,
    ]);
    expect(book.changeStatus(READING_2, { status: 'invalid' as ReadingStatus }, NOW, LOCAL_DATE).errors).toEqual([
      LibraryErrors.READING_STATUS_INVALID,
    ]);
    expect(book.changeStatus(READING_2, { status: ReadingStatus.FINISHED }, NOW, LOCAL_DATE).errors).toEqual([
      LibraryErrors.READING_FINISH_DATE_REQUIRED,
    ]);
    expect(
      book.changeStatus(READING_2, { status: ReadingStatus.FINISHED, finishedOn: '2026-12-09' }, NOW, LOCAL_DATE)
        .errors,
    ).toEqual([LibraryErrors.READING_DATE_IN_FUTURE]);
    expect(book.changeStatus(READING_1, { status: ReadingStatus.READING }, NOW, LOCAL_DATE).errors).toEqual([
      LibraryErrors.READING_REOPEN_NOT_ALLOWED,
    ]);
    expect(book.changeStatus(READING_1, { status: ReadingStatus.PAUSED }, NOW, LOCAL_DATE).errors).toEqual([
      LibraryErrors.READING_REOPEN_NOT_ALLOWED,
    ]);
  });
});

describe('LibraryItem reading edits, notes, ratings, deletion, and past readings', () => {
  test('updateProgress updates progress and updatedAt without changing statusChangedAt', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 300,
            statusChangedAt: EARLIER,
          }),
        ],
        updatedAt: EARLIER,
      }),
    );

    const updated = book.updateProgress(READING_1, { kind: 'page', value: 120 }, NOW, LOCAL_DATE);
    expect(updated.isOk).toBe(true);
    expect(updated.instance.updatedAt).toEqual(NOW);
    expect(updated.instance.readingById(READING_1)!.progress).toEqual({ kind: 'page', value: 120 });
    expect(updated.instance.readingById(READING_1)!.statusChangedAt).toEqual(EARLIER);

    expect(book.updateProgress(READING_9, { kind: 'percent', value: 50 }, NOW, LOCAL_DATE).errors).toEqual([
      LibraryErrors.READING_NOT_FOUND,
    ]);
    expect(book.updateProgress(READING_1, { kind: 'page', value: 301 }, NOW, LOCAL_DATE).errors).toEqual([
      LibraryErrors.PROGRESS_PAGE_OVER_TOTAL,
    ]);
    expect(book.updateProgress(READING_1, { kind: 'percent', value: 101 }, NOW, LOCAL_DATE).errors).toEqual([
      LibraryErrors.PROGRESS_INVALID,
    ]);
  });

  test('editReading leaves undefined fields, clears null fields, and updates preferredEditionId only for non-null editionId', () => {
    const book = LibraryItem.create(
      aBook({
        preferredEditionId: DEFAULT_EDITION_ID,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.FINISHED,
            editionId: DEFAULT_EDITION_ID,
            totalPages: 300,
            startedOn: '2026-01-01',
            finishedOn: '2026-01-20',
            progress: { kind: 'page', value: 300 },
          }),
        ],
      }),
    );

    const changedEdition = book.editReading(
      READING_1,
      { editionId: EDITION_B, totalPages: 350 },
      NOW,
      LOCAL_DATE,
    ).instance;
    expect(changedEdition.preferredEditionId).toBe(EDITION_B);
    expect(changedEdition.readingById(READING_1)!.editionId).toBe(EDITION_B);
    expect(changedEdition.readingById(READING_1)!.totalPages).toBe(350);
    expect(changedEdition.readingById(READING_1)!.startedOn).toBe('2026-01-01');

    const cleared = changedEdition.editReading(
      READING_1,
      { editionId: null, totalPages: null, progress: null, startedOn: null, finishedOn: null },
      NOW,
      LOCAL_DATE,
    ).instance;
    expect(cleared.preferredEditionId).toBe(EDITION_B);
    const reading = cleared.readingById(READING_1)!;
    expect(reading.editionId).toBeUndefined();
    expect(reading.totalPages).toBeUndefined();
    expect(reading.progress).toBeUndefined();
    expect(reading.startedOn).toBeUndefined();
    expect(reading.finishedOn).toBeUndefined();
  });

  test('a smaller total than the current page fails', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [aReading({ id: READING_1, totalPages: 300, progress: { kind: 'page', value: 250 } })],
      }),
    );

    expect(book.editReading(READING_1, { totalPages: 200 }, NOW, LOCAL_DATE).errors).toEqual([
      LibraryErrors.PROGRESS_PAGE_OVER_TOTAL,
    ]);
  });

  test('editReading rejects future dates, out-of-order dates, overlaps, and unknown reading', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.FINISHED,
            startedOn: '2026-01-01',
            finishedOn: '2026-01-20',
          }),
          aReading({
            id: READING_2,
            status: ReadingStatus.FINISHED,
            startedOn: '2026-02-01',
            finishedOn: '2026-02-15',
          }),
        ],
      }),
    );

    expect(book.editReading(READING_9, { totalPages: 100 }, NOW, LOCAL_DATE).errors).toEqual([
      LibraryErrors.READING_NOT_FOUND,
    ]);
    expect(book.editReading(READING_2, { finishedOn: '2026-12-09' }, NOW, LOCAL_DATE).errors).toEqual([
      LibraryErrors.READING_DATE_IN_FUTURE,
    ]);
    expect(book.editReading(READING_2, { startedOn: '2026-02-20' }, NOW, LOCAL_DATE).errors).toEqual([
      LibraryErrors.READING_DATES_OUT_OF_ORDER,
    ]);
    expect(book.editReading(READING_2, { startedOn: '2026-01-10' }, NOW, LOCAL_DATE).errors).toEqual([
      LibraryErrors.READING_OVERLAP,
    ]);
  });

  test('updateNotes sets, trims, and clears notes and checks length and reading existence', () => {
    const book = LibraryItem.create(aBook({ readings: [aReading({ id: READING_1 })] }));

    const saved = book.updateNotes(READING_1, '  Favorite chapter  ', NOW).instance;
    expect(saved.readingById(READING_1)!.notes).toBe('Favorite chapter');

    const cleared = saved.updateNotes(READING_1, null, NOW).instance;
    expect(cleared.readingById(READING_1)!.notes).toBeUndefined();

    expect(book.updateNotes(READING_9, 'note', NOW).errors).toEqual([LibraryErrors.READING_NOT_FOUND]);
    expect(book.updateNotes(READING_1, 'a'.repeat(10001), NOW).errors).toEqual([LibraryErrors.NOTES_TOO_LONG]);
  });

  test('rate sets and clears rating with visibility and validates inputs', () => {
    const book = LibraryItem.create(aBook({ readings: [aReading({ id: READING_1 })] }));

    const rated = book.rate(READING_1, 5, Visibility.PUBLIC, NOW).instance;
    expect(rated.readingById(READING_1)!.rating).toBe(5);
    expect(rated.readingById(READING_1)!.ratingVisibility).toBe(Visibility.PUBLIC);

    const cleared = rated.rate(READING_1, null, Visibility.PRIVATE, NOW).instance;
    expect(cleared.readingById(READING_1)!.rating).toBeUndefined();
    expect(cleared.readingById(READING_1)!.ratingVisibility).toBe(Visibility.PRIVATE);

    expect(book.rate(READING_9, 4, Visibility.PRIVATE, NOW).errors).toEqual([LibraryErrors.READING_NOT_FOUND]);
    expect(book.rate(READING_1, 6, Visibility.PRIVATE, NOW).errors).toEqual([LibraryErrors.RATING_INVALID]);
    expect(book.rate(READING_1, 4, 'friends' as Visibility, NOW).errors).toEqual([LibraryErrors.VISIBILITY_INVALID]);
  });

  test('deleting the only reading sends the book to A ler', () => {
    const book = LibraryItem.create(aBook({ readings: [aReading({ id: READING_1 })] }));
    const deleted = book.deleteReading(READING_1, NOW).instance;

    expect(deleted.readings).toHaveLength(0);
    expect(deleted.shelf).toBe(Shelf.TO_READ);
    expect(deleted.displayedShelf).toBe(DisplayedShelf.TO_READ);
  });

  test('deleting a reading keeps an existing shelf or remaining readings', () => {
    const withShelf = LibraryItem.create(aBook({ shelf: Shelf.WISHLIST, readings: [aReading({ id: READING_1 })] }));
    expect(withShelf.deleteReading(READING_1, NOW).instance.shelf).toBe(Shelf.WISHLIST);

    const withTwo = LibraryItem.create(aBook({ readings: [aReading({ id: READING_1 }), aReading({ id: READING_2 })] }));
    const afterDelete = withTwo.deleteReading(READING_1, NOW).instance;
    expect(afterDelete.readings).toHaveLength(1);
    expect(afterDelete.shelf).toBeUndefined();

    expect(withTwo.deleteReading(READING_9, NOW).errors).toEqual([LibraryErrors.READING_NOT_FOUND]);
  });

  test('a past reading keeps the shelf', () => {
    const book = LibraryItem.create(aBook({ shelf: Shelf.TO_READ, readings: [] }));
    const updated = book.recordPastReading({ readingId: READING_2, finishedOn: '2019-05' }, NOW).instance;

    expect(updated.displayedShelf).toBe(DisplayedShelf.TO_READ);
    expect(updated.readingById(READING_2)!.status).toBe(ReadingStatus.FINISHED);
    expect(updated.readingById(READING_2)!.finishedOn).toBe('2019-05');
  });

  test('recordPastReading validates dates, order, finish requirement, overlap, and id', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.FINISHED,
            startedOn: '2026-01-01',
            finishedOn: '2026-01-20',
          }),
        ],
      }),
    );

    expect(book.recordPastReading({ readingId: '', finishedOn: '2020-01' }, NOW).errors).toEqual(['INVALID_ID']);
    expect(book.recordPastReading({ readingId: READING_2, finishedOn: '2026-12-09' }, NOW).errors).toEqual([
      LibraryErrors.READING_DATE_IN_FUTURE,
    ]);
    expect(book.recordPastReading({ readingId: READING_2, startedOn: '2020-05-01' }, NOW).errors).toEqual([
      LibraryErrors.READING_FINISH_DATE_REQUIRED,
    ]);
    expect(
      book.recordPastReading({ readingId: READING_2, startedOn: '2020-05-10', finishedOn: '2020-05-01' }, NOW).errors,
    ).toEqual([LibraryErrors.READING_DATES_OUT_OF_ORDER]);
    expect(
      book.recordPastReading({ readingId: READING_2, startedOn: '2026-01-05', finishedOn: '2026-01-15' }, NOW).errors,
    ).toEqual([LibraryErrors.READING_OVERLAP]);
  });
});

describe('LibraryItem applyUndo', () => {
  test('undo of a start removes the reading and gives the shelf back', () => {
    const { book, undo } = LibraryItem.create(aBook({ shelf: Shelf.WISHLIST, readings: [] })).startReading(
      { readingId: READING_9, startedOn: '2026-12-07' },
      NOW,
    ).instance;

    const undone = book.applyUndo(LibraryUndo.create(undo!), NOW, LOCAL_DATE).instance;
    expect(undone.readings).toHaveLength(0);
    expect(undone.displayedShelf).toBe(DisplayedShelf.WISHLIST);
  });

  test('the undo of a start, replayed, fails', () => {
    const { book, undo } = LibraryItem.create(aBook({ shelf: Shelf.TO_READ, readings: [] })).startReading(
      { readingId: READING_9, startedOn: '2026-12-07' },
      NOW,
    ).instance;

    const parsedUndo = LibraryUndo.create(undo!);
    const first = book.applyUndo(parsedUndo, NOW, LOCAL_DATE);
    expect(first.isOk).toBe(true);
    expect(first.instance.applyUndo(parsedUndo, NOW, LOCAL_DATE).errors).toEqual([LibraryErrors.READING_NOT_FOUND]);
  });

  test('undo of remove_reading with null shelf fails BOOK_EMPTY when no readings remain', () => {
    const book = LibraryItem.create(aBook({ readings: [aReading({ id: READING_1 })] }));
    const undo = LibraryUndo.create({ kind: 'remove_reading', readingId: READING_1, shelf: null });

    expect(book.applyUndo(undo, NOW, LOCAL_DATE).errors).toEqual([LibraryErrors.BOOK_EMPTY]);
  });

  test('undo of restore_shelf restores previous shelf or rejects invariant violations', () => {
    const book = LibraryItem.create(aBook({ shelf: Shelf.TO_READ, readings: [] }));
    const { book: moved, undo } = book.moveToShelf(Shelf.WISHLIST, NOW).instance;

    const restored = moved.applyUndo(LibraryUndo.create(undo!), NOW, LOCAL_DATE).instance;
    expect(restored.displayedShelf).toBe(DisplayedShelf.TO_READ);

    const withOpen = LibraryItem.create(aBook({ readings: [aReading({ status: ReadingStatus.READING })] }));
    expect(
      withOpen.applyUndo(LibraryUndo.create({ kind: 'restore_shelf', shelf: Shelf.TO_READ }), NOW, LOCAL_DATE).errors,
    ).toEqual([LibraryErrors.SHELF_WITH_OPEN_READING]);

    const withFinished = LibraryItem.create(aBook({ shelf: Shelf.TO_READ, readings: [aReading({ id: READING_1 })] }));
    const backToFinished = withFinished.applyUndo(
      LibraryUndo.create({ kind: 'restore_shelf', shelf: null }),
      NOW,
      LOCAL_DATE,
    ).instance;
    expect(backToFinished.shelf).toBeUndefined();
    expect(backToFinished.displayedShelf).toBe(DisplayedShelf.FINISHED);
  });

  test('undo of restore_reading restores status, progress, finishedOn, and enforces invariants', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 200,
            progress: { kind: 'page', value: 75 },
            statusChangedAt: EARLIER,
          }),
        ],
      }),
    );

    const { book: finished, undo } = book.changeStatus(
      READING_1,
      { status: ReadingStatus.FINISHED, finishedOn: '2026-12-01' },
      NOW,
      LOCAL_DATE,
    ).instance;

    const later = new Date('2026-12-08T00:00:00.000Z');
    const restored = finished.applyUndo(LibraryUndo.create(undo!), later, '2026-12-08').instance;
    const reading = restored.readingById(READING_1)!;
    expect(reading.status).toBe(ReadingStatus.READING);
    expect(reading.progress).toEqual({ kind: 'page', value: 75 });
    expect(reading.finishedOn).toBeUndefined();
    expect(reading.statusChangedAt).toEqual(later);
    expect(restored.updatedAt).toEqual(later);

    // Reopening via restore_reading when another reading is open fails READING_REOPEN_NOT_ALLOWED
    const withAnotherOpen = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.FINISHED,
            startedOn: '2026-01-01',
            finishedOn: '2026-01-10',
          }),
          aReading({ id: READING_2, status: ReadingStatus.READING, startedOn: '2026-11-01' }),
        ],
      }),
    );
    expect(
      withAnotherOpen.applyUndo(
        LibraryUndo.create({
          kind: 'restore_reading',
          readingId: READING_1,
          status: ReadingStatus.READING,
          progress: null,
          finishedOn: null,
        }),
        NOW,
        LOCAL_DATE,
      ).errors,
    ).toEqual([LibraryErrors.READING_REOPEN_NOT_ALLOWED]);

    // Reopening via restore_reading when a shelf is set fails SHELF_WITH_OPEN_READING
    const movedToShelfAfterFinish = LibraryItem.create(
      aBook({
        shelf: Shelf.TO_READ,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.FINISHED,
            startedOn: '2026-01-01',
            finishedOn: '2026-01-10',
          }),
        ],
      }),
    );
    expect(
      movedToShelfAfterFinish.applyUndo(
        LibraryUndo.create({
          kind: 'restore_reading',
          readingId: READING_1,
          status: ReadingStatus.READING,
          progress: null,
          finishedOn: null,
        }),
        NOW,
        LOCAL_DATE,
      ).errors,
    ).toEqual([LibraryErrors.SHELF_WITH_OPEN_READING]);

    // Restoring an unknown reading fails READING_NOT_FOUND
    expect(
      book.applyUndo(
        LibraryUndo.create({
          kind: 'restore_reading',
          readingId: READING_9,
          status: ReadingStatus.READING,
          progress: null,
          finishedOn: null,
        }),
        NOW,
        LOCAL_DATE,
      ).errors,
    ).toEqual([LibraryErrors.READING_NOT_FOUND]);

    // Restoring a future finishedOn fails READING_DATE_IN_FUTURE
    expect(
      book.applyUndo(
        LibraryUndo.create({
          kind: 'restore_reading',
          readingId: READING_1,
          status: ReadingStatus.FINISHED,
          progress: { kind: 'page', value: 200 },
          finishedOn: '2026-12-09',
        }),
        NOW,
        LOCAL_DATE,
      ).errors,
    ).toEqual([LibraryErrors.READING_DATE_IN_FUTURE]);
  });
});
