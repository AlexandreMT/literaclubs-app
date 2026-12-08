import { LibraryItem, LibraryUndo, ReadingProgressSource, ReadingStatus, Shelf, Visibility } from '../../../../index';
import { aBook, aReading } from '../mock/library-item.mock';

const NOW = new Date('2026-12-08T01:30:00.000Z');
const LATER = new Date('2026-12-08T02:00:00.000Z');
const LOCAL_DATE = '2026-12-07';
const NEXT_LOCAL_DATE = '2026-12-08';
const READING_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const READING_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('LibraryItem pendingProgressEntries', () => {
  test('updateProgress records an update entry when an open reading progress changes (page or percent)', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 320,
          }),
        ],
      }),
    );

    const first = book.updateProgress(READING_1, { kind: 'page', value: 80 }, NOW, LOCAL_DATE).instance;
    expect(first.pendingProgressEntries).toHaveLength(1);
    expect(first.pendingProgressEntries[0]).toMatchObject({
      readingId: READING_1,
      accountId: book.accountId,
      progress: { kind: 'page', value: 80 },
      totalPages: 320,
      source: ReadingProgressSource.UPDATE,
      recordedAt: NOW,
      localDate: LOCAL_DATE,
    });

    // Switching kind to percent even with same numeric value records a new entry
    const switchedKind = first.updateProgress(
      READING_1,
      { kind: 'percent', value: 80 },
      LATER,
      NEXT_LOCAL_DATE,
    ).instance;
    expect(switchedKind.pendingProgressEntries).toHaveLength(2);
    expect(switchedKind.pendingProgressEntries[1]).toMatchObject({
      progress: { kind: 'percent', value: 80 },
      source: ReadingProgressSource.UPDATE,
      recordedAt: LATER,
      localDate: NEXT_LOCAL_DATE,
    });
  });

  test('updateProgress also records on a paused reading', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.PAUSED,
            startedOn: '2026-11-01',
            totalPages: 200,
            progress: { kind: 'page', value: 40 },
          }),
        ],
      }),
    );

    const updated = book.updateProgress(READING_1, { kind: 'page', value: 55 }, NOW, LOCAL_DATE).instance;
    expect(updated.pendingProgressEntries).toHaveLength(1);
    expect(updated.pendingProgressEntries[0]).toMatchObject({
      progress: { kind: 'page', value: 55 },
      source: ReadingProgressSource.UPDATE,
    });
  });

  test('changeStatus from open reading to FINISHED records a finish entry with end progress', () => {
    const withPages = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 320,
            progress: { kind: 'page', value: 180 },
          }),
        ],
      }),
    );

    const finished = withPages.changeStatus(
      READING_1,
      { status: ReadingStatus.FINISHED, finishedOn: '2026-12-07' },
      NOW,
      LOCAL_DATE,
    ).instance.book;

    expect(finished.pendingProgressEntries).toHaveLength(1);
    expect(finished.pendingProgressEntries[0]).toMatchObject({
      readingId: READING_1,
      accountId: withPages.accountId,
      progress: { kind: 'page', value: 320 },
      totalPages: 320,
      source: ReadingProgressSource.FINISH,
      recordedAt: NOW,
      localDate: LOCAL_DATE,
    });

    const withoutPages = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.PAUSED,
            startedOn: '2026-11-01',
          }),
        ],
      }),
    );

    const finishedPercent = withoutPages.changeStatus(
      READING_1,
      { status: ReadingStatus.FINISHED, finishedOn: '2026-12-07' },
      NOW,
      LOCAL_DATE,
    ).instance.book;

    expect(finishedPercent.pendingProgressEntries).toHaveLength(1);
    expect(finishedPercent.pendingProgressEntries[0]).toMatchObject({
      progress: { kind: 'percent', value: 100 },
      totalPages: undefined,
      source: ReadingProgressSource.FINISH,
    });
  });

  test('editReading records an edit entry when an open reading progress changes or is cleared', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 300,
            progress: { kind: 'page', value: 50 },
          }),
        ],
      }),
    );

    const edited = book.editReading(
      READING_1,
      { totalPages: 350, progress: { kind: 'page', value: 110 } },
      NOW,
      LOCAL_DATE,
    ).instance;
    expect(edited.pendingProgressEntries).toHaveLength(1);
    expect(edited.pendingProgressEntries[0]).toMatchObject({
      progress: { kind: 'page', value: 110 },
      totalPages: 350,
      source: ReadingProgressSource.EDIT,
      recordedAt: NOW,
      localDate: LOCAL_DATE,
    });

    const cleared = edited.editReading(READING_1, { progress: null }, LATER, NEXT_LOCAL_DATE).instance;
    expect(cleared.pendingProgressEntries).toHaveLength(2);
    expect(cleared.pendingProgressEntries[1]).toMatchObject({
      progress: { kind: 'page', value: 0 },
      totalPages: 350,
      source: ReadingProgressSource.EDIT,
      recordedAt: LATER,
      localDate: NEXT_LOCAL_DATE,
    });
  });

  test('applyUndo records an undo entry when restoring a different progress (including null back to zero)', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 250,
            progress: { kind: 'page', value: 90 },
          }),
        ],
      }),
    );

    const { book: finished, undo } = book.changeStatus(
      READING_1,
      { status: ReadingStatus.FINISHED, finishedOn: '2026-12-07' },
      NOW,
      LOCAL_DATE,
    ).instance;

    const undone = finished.applyUndo(LibraryUndo.create(undo!), LATER, NEXT_LOCAL_DATE).instance;
    expect(undone.pendingProgressEntries).toHaveLength(2);
    expect(undone.pendingProgressEntries[0]).toMatchObject({
      progress: { kind: 'page', value: 250 },
      source: ReadingProgressSource.FINISH,
      localDate: LOCAL_DATE,
    });
    expect(undone.pendingProgressEntries[1]).toMatchObject({
      progress: { kind: 'page', value: 90 },
      totalPages: 250,
      source: ReadingProgressSource.UNDO,
      recordedAt: LATER,
      localDate: NEXT_LOCAL_DATE,
    });

    // Undoing a finish of a reading that had no progress prior to finishing records 0
    const fresh = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 250,
          }),
        ],
      }),
    );
    const finishedFresh = fresh.changeStatus(
      READING_1,
      { status: ReadingStatus.FINISHED, finishedOn: '2026-12-07' },
      NOW,
      LOCAL_DATE,
    ).instance;
    const undoneFresh = finishedFresh.book.applyUndo(
      LibraryUndo.create(finishedFresh.undo!),
      LATER,
      LOCAL_DATE,
    ).instance;
    expect(undoneFresh.pendingProgressEntries).toHaveLength(2);
    expect(undoneFresh.pendingProgressEntries[1]).toMatchObject({
      progress: { kind: 'page', value: 0 },
      totalPages: 250,
      source: ReadingProgressSource.UNDO,
    });
  });

  test('does NOT record for same value, closed readings, non-progress transitions, past/markRead, or pause/undo-pause', () => {
    const onShelf = LibraryItem.create(aBook({ shelf: Shelf.TO_READ, readings: [] }));

    expect(onShelf.moveToShelf(Shelf.WISHLIST, NOW).instance.book.pendingProgressEntries).toEqual([]);
    expect(
      onShelf.startReading({ readingId: READING_1, startedOn: '2026-12-07', totalPages: 200 }, NOW).instance.book
        .pendingProgressEntries,
    ).toEqual([]);
    expect(
      onShelf.markRead({ readingId: READING_1, finishedOn: '2026-12-07' }, NOW).instance.book.pendingProgressEntries,
    ).toEqual([]);
    expect(
      onShelf.recordPastReading({ readingId: READING_1, finishedOn: '2020-05' }, NOW).instance.pendingProgressEntries,
    ).toEqual([]);

    const open = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 200,
            progress: { kind: 'page', value: 80 },
          }),
        ],
      }),
    );

    // Same progress value
    expect(
      open.updateProgress(READING_1, { kind: 'page', value: 80 }, NOW, LOCAL_DATE).instance.pendingProgressEntries,
    ).toEqual([]);
    expect(
      open.editReading(READING_1, { progress: { kind: 'page', value: 80 } }, NOW, LOCAL_DATE).instance
        .pendingProgressEntries,
    ).toEqual([]);

    // Non-progress edits (dates, totalPages, notes, rating)
    expect(
      open.editReading(READING_1, { totalPages: 220, startedOn: '2026-11-02' }, NOW, LOCAL_DATE).instance
        .pendingProgressEntries,
    ).toEqual([]);
    expect(open.updateNotes(READING_1, 'Good notes', NOW).instance.pendingProgressEntries).toEqual([]);
    expect(open.rate(READING_1, 4, Visibility.PRIVATE, NOW).instance.pendingProgressEntries).toEqual([]);

    // Status changes that do not change progress (pause, undo pause, abandon)
    const paused = open.changeStatus(READING_1, { status: ReadingStatus.PAUSED }, NOW, LOCAL_DATE).instance;
    expect(paused.book.pendingProgressEntries).toEqual([]);
    expect(
      paused.book.applyUndo(LibraryUndo.create(paused.undo!), LATER, LOCAL_DATE).instance.pendingProgressEntries,
    ).toEqual([]);
    expect(
      open.changeStatus(READING_1, { status: ReadingStatus.ABANDONED }, NOW, LOCAL_DATE).instance.book
        .pendingProgressEntries,
    ).toEqual([]);

    // Finishing when already at totalPages
    const alreadyAtEnd = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 200,
            progress: { kind: 'page', value: 200 },
          }),
        ],
      }),
    );
    expect(
      alreadyAtEnd.changeStatus(
        READING_1,
        { status: ReadingStatus.FINISHED, finishedOn: '2026-12-07' },
        NOW,
        LOCAL_DATE,
      ).instance.book.pendingProgressEntries,
    ).toEqual([]);

    // Closed reading (finished / abandoned): updateProgress, editReading with progress, reopen, or abandoned->finished
    const closed = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.FINISHED,
            startedOn: '2026-01-01',
            finishedOn: '2026-01-20',
            totalPages: 200,
            progress: { kind: 'page', value: 200 },
          }),
          aReading({
            id: READING_2,
            status: ReadingStatus.ABANDONED,
            startedOn: '2026-02-01',
            totalPages: 200,
            progress: { kind: 'page', value: 30 },
          }),
        ],
      }),
    );

    expect(
      closed.updateProgress(READING_1, { kind: 'page', value: 150 }, NOW, LOCAL_DATE).instance.pendingProgressEntries,
    ).toEqual([]);
    expect(
      closed.editReading(READING_1, { progress: { kind: 'page', value: 150 } }, NOW, LOCAL_DATE).instance
        .pendingProgressEntries,
    ).toEqual([]);
    expect(
      closed.changeStatus(READING_2, { status: ReadingStatus.FINISHED, finishedOn: '2026-02-15' }, NOW, LOCAL_DATE)
        .instance.book.pendingProgressEntries,
    ).toEqual([]);
  });

  test('deleteReading drops pending progress entries for the deleted reading', () => {
    const book = LibraryItem.create(
      aBook({
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 200,
          }),
        ],
      }),
    );

    const withEntry = book.updateProgress(READING_1, { kind: 'page', value: 50 }, NOW, LOCAL_DATE).instance;
    expect(withEntry.pendingProgressEntries).toHaveLength(1);

    const deleted = withEntry.deleteReading(READING_1, LATER).instance;
    expect(deleted.pendingProgressEntries).toEqual([]);
  });
});
