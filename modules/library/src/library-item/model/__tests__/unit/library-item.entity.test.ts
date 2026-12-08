import {
  DisplayedShelf,
  LibraryErrors,
  LibraryItem,
  Reading,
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
  aReadingProps,
} from '../mock/library-item.mock';

describe('Reading creation and validation', () => {
  test('creates a valid reading and exposes all getters', () => {
    const createdAt = new Date('2026-01-01T10:00:00.000Z');
    const updatedAt = new Date('2026-01-02T10:00:00.000Z');
    const statusChangedAt = new Date('2026-01-03T10:00:00.000Z');
    const result = Reading.tryCreate(
      aReadingProps({
        status: ReadingStatus.READING,
        editionId: DEFAULT_EDITION_ID,
        totalPages: 320,
        startedOn: '2026-01-01',
        progress: { kind: 'page', value: 120 },
        rating: 4,
        ratingVisibility: Visibility.PUBLIC,
        notes: '  Compelling opening  ',
        clubId: DEFAULT_CLUB_ID,
        clubReadingId: DEFAULT_CLUB_READING_ID,
        createdAt,
        updatedAt,
        statusChangedAt,
      }),
    );

    expect(result.isOk).toBe(true);
    const reading = result.instance;
    expect(reading.status).toBe(ReadingStatus.READING);
    expect(reading.editionId).toBe(DEFAULT_EDITION_ID);
    expect(reading.totalPages).toBe(320);
    expect(reading.startedOn).toBe('2026-01-01');
    expect(reading.finishedOn).toBeUndefined();
    expect(reading.progress).toEqual({ kind: 'page', value: 120 });
    expect(reading.rating).toBe(4);
    expect(reading.ratingVisibility).toBe(Visibility.PUBLIC);
    expect(reading.notes).toBe('Compelling opening');
    expect(reading.clubId).toBe(DEFAULT_CLUB_ID);
    expect(reading.clubReadingId).toBe(DEFAULT_CLUB_READING_ID);
    expect(reading.createdAt).toEqual(createdAt);
    expect(reading.updatedAt).toEqual(updatedAt);
    expect(reading.statusChangedAt).toEqual(statusChangedAt);
    expect(reading.isOpen).toBe(true);
    expect(reading.isUndated).toBe(false);
  });

  test('normalizes empty or whitespace-only notes to undefined', () => {
    expect(Reading.create(aReadingProps({ notes: '' })).notes).toBeUndefined();
    expect(Reading.create(aReadingProps({ notes: '   \n\t  ' })).notes).toBeUndefined();
  });

  test('isUndated is true only when both startedOn and finishedOn are absent', () => {
    expect(Reading.create(aReadingProps({ status: ReadingStatus.FINISHED })).isUndated).toBe(true);
    expect(Reading.create(aReadingProps({ status: ReadingStatus.FINISHED, finishedOn: '2026-01-10' })).isUndated).toBe(
      false,
    );
    expect(Reading.create(aReadingProps({ status: ReadingStatus.READING, startedOn: '2026-01-10' })).isUndated).toBe(
      false,
    );
  });

  test('validates enums and ids', () => {
    expect(Reading.tryCreate(aReadingProps({ status: 'invalid' as ReadingStatus })).errors).toEqual([
      LibraryErrors.READING_STATUS_INVALID,
    ]);
    expect(Reading.tryCreate(aReadingProps({ ratingVisibility: 'friends' as Visibility })).errors).toEqual([
      LibraryErrors.VISIBILITY_INVALID,
    ]);
    expect(Reading.tryCreate(aReadingProps({ id: 'bad-id' })).errors).toEqual(['INVALID_ID']);
    expect(Reading.tryCreate(aReadingProps({ editionId: 'bad-id' })).errors).toEqual(['INVALID_ID']);
    expect(Reading.tryCreate(aReadingProps({ editionId: 123 as unknown as string })).errors).toEqual(['INVALID_ID']);
    expect(Reading.create(aReadingProps({ editionId: '   ' })).editionId).toBeUndefined();
    expect(Reading.tryCreate(aReadingProps({ notes: 'a'.repeat(10001) })).errors).toEqual([
      LibraryErrors.NOTES_TOO_LONG,
    ]);
  });

  test('requires clubId and clubReadingId to be paired', () => {
    expect(Reading.tryCreate(aReadingProps({ clubId: DEFAULT_CLUB_ID, clubReadingId: undefined })).errors).toEqual([
      LibraryErrors.CLUB_LINK_INVALID,
    ]);
    expect(
      Reading.tryCreate(aReadingProps({ clubId: undefined, clubReadingId: DEFAULT_CLUB_READING_ID })).errors,
    ).toEqual([LibraryErrors.CLUB_LINK_INVALID]);
    expect(
      Reading.tryCreate(aReadingProps({ clubId: DEFAULT_CLUB_ID, clubReadingId: DEFAULT_CLUB_READING_ID })).isOk,
    ).toBe(true);
  });

  test('cloneWith revalidates invariants', () => {
    const reading = Reading.create(aReadingProps({ status: ReadingStatus.READING, startedOn: '2026-01-10' }));
    expect(reading.cloneWith({ status: ReadingStatus.FINISHED }).errors).toEqual([
      LibraryErrors.READING_FINISH_DATE_REQUIRED,
    ]);
    const finished = reading.cloneWith({ status: ReadingStatus.FINISHED, finishedOn: '2026-01-20' });
    expect(finished.isOk).toBe(true);
    expect(finished.instance.isOpen).toBe(false);
  });
});

describe('LibraryItem invariants', () => {
  test('two open readings fail', () =>
    expect(
      LibraryItem.tryCreate(
        aBook({ readings: [aReading({ status: ReadingStatus.READING }), aReading({ status: ReadingStatus.PAUSED })] }),
      ).errors,
    ).toContain(LibraryErrors.OPEN_READING_EXISTS));

  test('a shelf with an open reading fails', () =>
    expect(
      LibraryItem.tryCreate(aBook({ shelf: Shelf.TO_READ, readings: [aReading({ status: ReadingStatus.READING })] }))
        .errors,
    ).toContain(LibraryErrors.SHELF_WITH_OPEN_READING));

  test('no shelf and no reading fails', () =>
    expect(LibraryItem.tryCreate(aBook({ shelf: undefined, readings: [] })).errors).toEqual([
      LibraryErrors.BOOK_EMPTY,
    ]));

  test('finish before start fails, same month passes', () => {
    expect(
      Reading.tryCreate(
        aReadingProps({ status: ReadingStatus.FINISHED, startedOn: '2026-03-15', finishedOn: '2026-03-10' }),
      ).errors,
    ).toEqual([LibraryErrors.READING_DATES_OUT_OF_ORDER]);
    expect(
      Reading.tryCreate(
        aReadingProps({ status: ReadingStatus.FINISHED, startedOn: '2026-03-15', finishedOn: '2026-03' }),
      ).isOk,
    ).toBe(true);
  });

  test('finished with a start and no end fails; undated or finish-only passes', () => {
    expect(
      Reading.tryCreate(aReadingProps({ status: ReadingStatus.FINISHED, startedOn: '2026-03-15' })).errors,
    ).toEqual([LibraryErrors.READING_FINISH_DATE_REQUIRED]);
    expect(Reading.tryCreate(aReadingProps({ status: ReadingStatus.FINISHED })).isOk).toBe(true);
    expect(Reading.tryCreate(aReadingProps({ status: ReadingStatus.FINISHED, finishedOn: '2026-03-15' })).isOk).toBe(
      true,
    );
  });

  test('reading without start fails', () =>
    expect(Reading.tryCreate(aReadingProps({ status: ReadingStatus.READING, startedOn: undefined })).errors).toEqual([
      LibraryErrors.READING_START_REQUIRED,
    ]));

  test('day-precision readings that overlap fail; touching or month precision pass', () => {
    const first = aReading({ status: ReadingStatus.FINISHED, startedOn: '2026-01-01', finishedOn: '2026-01-20' });
    expect(
      LibraryItem.tryCreate(
        aBook({ readings: [first, aReading({ status: ReadingStatus.READING, startedOn: '2026-01-10' })] }),
      ).errors,
    ).toEqual([LibraryErrors.READING_OVERLAP]);
    expect(
      LibraryItem.tryCreate(
        aBook({ readings: [first, aReading({ status: ReadingStatus.READING, startedOn: '2026-01-20' })] }),
      ).isOk,
    ).toBe(true);
    expect(
      LibraryItem.tryCreate(
        aBook({
          readings: [first, aReading({ status: ReadingStatus.FINISHED, startedOn: '2026-01', finishedOn: '2026-01' })],
        }),
      ).isOk,
    ).toBe(true);
  });

  test('page over total fails; page without total fails; percent without total passes', () => {
    expect(
      Reading.tryCreate(aReadingProps({ totalPages: 100, progress: { kind: 'page', value: 101 } })).errors,
    ).toEqual([LibraryErrors.PROGRESS_PAGE_OVER_TOTAL]);
    expect(
      Reading.tryCreate(aReadingProps({ totalPages: undefined, progress: { kind: 'page', value: 1 } })).errors,
    ).toEqual([LibraryErrors.PROGRESS_PAGE_NEEDS_TOTAL]);
    expect(
      Reading.tryCreate(aReadingProps({ totalPages: undefined, progress: { kind: 'percent', value: 50 } })).isOk,
    ).toBe(true);
  });

  test('validates LibraryItem ids and shelf', () => {
    expect(LibraryItem.tryCreate(aBook({ accountId: '' })).errors).toEqual(['INVALID_ID']);
    expect(LibraryItem.tryCreate(aBook({ workId: 'not-a-uuid' })).errors).toEqual(['INVALID_ID']);
    expect(LibraryItem.tryCreate(aBook({ preferredEditionId: 'bad' })).errors).toEqual(['INVALID_ID']);
    expect(LibraryItem.tryCreate(aBook({ shelf: 'invalid' as Shelf, readings: [] })).errors).toEqual([
      LibraryErrors.SHELF_INVALID,
    ]);
  });

  test('collects reading validation errors when creating LibraryItem', () => {
    const invalidReading = Reading.create(aReadingProps());
    (invalidReading.props as { rating?: number }).rating = 99;
    expect(LibraryItem.tryCreate(aBook({ readings: [invalidReading] })).errors).toEqual([LibraryErrors.RATING_INVALID]);
  });
});

describe('LibraryItem views', () => {
  test('numbers undated first, then by start (or finish when start is absent), then createdAt', () => {
    const undatedLate = aReading({
      status: ReadingStatus.FINISHED,
      createdAt: new Date('2026-03-01T00:00:00.000Z'),
    });
    const undatedEarly = aReading({
      status: ReadingStatus.FINISHED,
      createdAt: new Date('2025-01-01T00:00:00.000Z'),
    });
    const may2024 = aReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2024-05',
      finishedOn: '2024-05',
      createdAt: new Date('2024-05-01T00:00:00.000Z'),
    });
    const jan2022 = aReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2022-01-03',
      finishedOn: '2022-01-20',
      createdAt: new Date('2022-01-03T00:00:00.000Z'),
    });
    const finishOnly2023 = aReading({
      status: ReadingStatus.FINISHED,
      finishedOn: '2023-06',
      createdAt: new Date('2023-06-01T00:00:00.000Z'),
    });

    const book = LibraryItem.create(aBook({ readings: [undatedLate, may2024, jan2022, undatedEarly, finishOnly2023] }));

    expect(book.orderedReadings.map((r) => r.id)).toEqual([
      undatedEarly.id,
      undatedLate.id,
      jan2022.id,
      finishOnly2023.id,
      may2024.id,
    ]);
    expect(book.numberOf(undatedEarly.id)).toBe(1);
    expect(book.numberOf(undatedLate.id)).toBe(2);
    expect(book.numberOf(jan2022.id)).toBe(3);
    expect(book.numberOf(finishOnly2023.id)).toBe(4);
    expect(book.numberOf(may2024.id)).toBe(5);
    expect(book.numberOf('00000000-0000-4000-8000-000000000000')).toBe(0);
    expect(book.readingById(jan2022.id)?.id).toBe(jan2022.id);
    expect(book.readingById('00000000-0000-4000-8000-000000000000')).toBeUndefined();
  });

  test('numbers undated first, then by start for 3 readings (1, 3, 2)', () => {
    const undated = aReading({
      status: ReadingStatus.FINISHED,
      createdAt: new Date('2026-01-03T00:00:00.000Z'),
    });
    const may2024 = aReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2024-05',
      finishedOn: '2024-06',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const jan2022 = aReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2022-01-03',
      finishedOn: '2022-01-10',
      createdAt: new Date('2026-01-02T00:00:00.000Z'),
    });

    const book = LibraryItem.create(aBook({ readings: [undated, may2024, jan2022] }));
    expect([book.numberOf(undated.id), book.numberOf(may2024.id), book.numberOf(jan2022.id)]).toEqual([1, 3, 2]);
  });

  test.each([
    [[{ status: ReadingStatus.FINISHED }, { status: ReadingStatus.READING }], undefined, DisplayedShelf.READING],
    [[{ status: ReadingStatus.FINISHED }, { status: ReadingStatus.PAUSED }], undefined, DisplayedShelf.PAUSED],
    [[], Shelf.WISHLIST, DisplayedShelf.WISHLIST],
    [[{ status: ReadingStatus.FINISHED }], Shelf.TO_READ, DisplayedShelf.TO_READ],
    [
      [
        { status: ReadingStatus.FINISHED, startedOn: '2020-01-01', finishedOn: '2020-02-01' },
        { status: ReadingStatus.ABANDONED, startedOn: '2025-01-01' },
      ],
      undefined,
      DisplayedShelf.ABANDONED,
    ],
    [
      [
        { status: ReadingStatus.ABANDONED, startedOn: '2020-01-01' },
        { status: ReadingStatus.FINISHED, startedOn: '2025-01-01', finishedOn: '2025-02-01' },
      ],
      undefined,
      DisplayedShelf.FINISHED,
    ],
  ])('readings %j with shelf %s show %s', (readingSpecs, shelf, expected) => {
    const readings = readingSpecs.map((spec) => aReading(spec));
    const book = LibraryItem.create(aBook({ shelf, readings }));
    expect(book.displayedShelf).toBe(expected);
  });

  test('openReading returns the active reading or paused reading when present', () => {
    const finished = aReading({ status: ReadingStatus.FINISHED });
    const paused = aReading({ status: ReadingStatus.PAUSED });
    const withOpen = LibraryItem.create(aBook({ readings: [finished, paused] }));
    const withoutOpen = LibraryItem.create(aBook({ readings: [finished] }));

    expect(withOpen.openReading?.id).toBe(paused.id);
    expect(withoutOpen.openReading).toBeUndefined();
  });

  test('reread count is finished readings minus one', () => {
    const threeFinishedOneAbandoned = LibraryItem.create(
      aBook({
        readings: [
          aReading({ status: ReadingStatus.FINISHED }),
          aReading({ status: ReadingStatus.FINISHED }),
          aReading({ status: ReadingStatus.ABANDONED }),
          aReading({ status: ReadingStatus.FINISHED }),
        ],
      }),
    );
    const zeroFinished = LibraryItem.create(aBook({ shelf: Shelf.TO_READ, readings: [] }));
    const oneFinished = LibraryItem.create(aBook({ readings: [aReading({ status: ReadingStatus.FINISHED })] }));

    expect(threeFinishedOneAbandoned.rereadCount).toBe(2);
    expect(zeroFinished.rereadCount).toBe(0);
    expect(oneFinished.rereadCount).toBe(0);
  });

  test('exposes LibraryItem getters and tie-breaks reading order by id when timestamps match', () => {
    const sameTime = new Date('2026-01-01T00:00:00.000Z');
    const laterId = aReading({
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      status: ReadingStatus.FINISHED,
      createdAt: sameTime,
    });
    const earlierId = aReading({
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      status: ReadingStatus.FINISHED,
      createdAt: sameTime,
    });

    const book = LibraryItem.create(
      aBook({
        preferredEditionId: DEFAULT_EDITION_ID,
        readings: [laterId, earlierId],
      }),
    );

    expect(book.accountId).toBeDefined();
    expect(book.workId).toBeDefined();
    expect(book.preferredEditionId).toBe(DEFAULT_EDITION_ID);
    expect(book.readings).toHaveLength(2);
    expect(book.orderedReadings.map((r) => r.id)).toEqual([earlierId.id, laterId.id]);
  });
});
