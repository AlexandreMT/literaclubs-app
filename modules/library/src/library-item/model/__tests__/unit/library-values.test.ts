import {
  DisplayedShelf,
  LIBRARY_BOOKS_PAGE_SIZE,
  LibraryErrors,
  NOTES_MAX_LENGTH,
  OWNERSHIP_MAX_WORK_IDS,
  QUOTE_TEXT_MAX_LENGTH,
  RATING_MAX,
  RATING_MIN,
  RECENT_FINISHED_SIZE,
  Rating,
  ReadingDate,
  ReadingNotes,
  ReadingProgress,
  ReadingStatus,
  Shelf,
  TOTAL_PAGES_MAX,
  TO_READ_SAMPLE_SIZE,
  TotalPages,
  Visibility,
  isLibraryErrorCode,
  isOpenStatus,
  type ProgressValue,
} from '../../../../index';

describe('LibraryErrors and constants', () => {
  test('exports the expected limits', () => {
    expect(NOTES_MAX_LENGTH).toBe(10000);
    expect(QUOTE_TEXT_MAX_LENGTH).toBe(2000);
    expect(RATING_MIN).toBe(1);
    expect(RATING_MAX).toBe(5);
    expect(TOTAL_PAGES_MAX).toBe(20000);
    expect(LIBRARY_BOOKS_PAGE_SIZE).toBe(24);
    expect(TO_READ_SAMPLE_SIZE).toBe(6);
    expect(RECENT_FINISHED_SIZE).toBe(6);
    expect(OWNERSHIP_MAX_WORK_IDS).toBe(50);
  });

  test('recognizes every library error code including CLUB_LINK_INVALID', () => {
    expect(LibraryErrors.CLUB_LINK_INVALID).toBe('CLUB_LINK_INVALID');
    for (const code of Object.values(LibraryErrors)) {
      expect(isLibraryErrorCode(code)).toBe(true);
    }
    expect(isLibraryErrorCode('NOT_A_LIBRARY_ERROR')).toBe(false);
    expect(Object.keys(LibraryErrors)).toHaveLength(34);
  });
});

describe('Library enums', () => {
  test('defines expected shelf, status, visibility and displayed shelf values', () => {
    expect(Object.values(Shelf)).toEqual(['to_read', 'wishlist']);
    expect(Object.values(ReadingStatus)).toEqual(['reading', 'paused', 'abandoned', 'finished']);
    expect(Object.values(Visibility)).toEqual(['private', 'public']);
    expect(Object.values(DisplayedShelf)).toEqual([
      'reading',
      'paused',
      'to_read',
      'wishlist',
      'finished',
      'abandoned',
    ]);
  });

  test('isOpenStatus is true only for reading and paused', () => {
    expect(isOpenStatus(ReadingStatus.READING)).toBe(true);
    expect(isOpenStatus(ReadingStatus.PAUSED)).toBe(true);
    expect(isOpenStatus(ReadingStatus.ABANDONED)).toBe(false);
    expect(isOpenStatus(ReadingStatus.FINISHED)).toBe(false);
  });
});

describe('ReadingProgress', () => {
  test.each([
    [{ kind: 'page', value: 0 }, true],
    [{ kind: 'page', value: 120 }, true],
    [{ kind: 'page', value: -1 }, false],
    [{ kind: 'page', value: 1.5 }, false],
    [{ kind: 'percent', value: 0 }, true],
    [{ kind: 'percent', value: 100 }, true],
    [{ kind: 'percent', value: -1 }, false],
    [{ kind: 'percent', value: 101 }, false],
    [{ kind: 'percent', value: 2.5 }, false],
    [{ kind: 'unknown', value: 10 }, false],
    [{ kind: 'page', value: Number.NaN }, false],
  ])('progress %j valid: %s', (value, ok) => {
    const result = ReadingProgress.tryCreate(value as ProgressValue);
    expect(result.isOk).toBe(ok);
    if (!ok) {
      expect(result.errors).toEqual(['PROGRESS_INVALID']);
    }
  });

  test('rejects non-object inputs and exposes kind, create, and equals', () => {
    expect(ReadingProgress.tryCreate(null as unknown as ProgressValue).errors).toEqual(['PROGRESS_INVALID']);
    const a = ReadingProgress.create({ kind: 'page', value: 42 });
    const b = ReadingProgress.create({ kind: 'page', value: 42 });
    const c = ReadingProgress.create({ kind: 'percent', value: 42 });
    expect(a.kind).toBe('page');
    expect(a.value).toEqual({ kind: 'page', value: 42 });
    expect(a.equals(b)).toBe(true);
    expect(a.equals(c)).toBe(false);
  });
});

describe('Rating', () => {
  test('rating 1 to 5', () => {
    expect(Rating.tryCreate(0).errors).toEqual(['RATING_INVALID']);
    expect(Rating.tryCreate(6).errors).toEqual(['RATING_INVALID']);
    expect(Rating.tryCreate(3.5).errors).toEqual(['RATING_INVALID']);
    expect(Rating.tryCreate(Number.NaN).errors).toEqual(['RATING_INVALID']);
    expect(Rating.tryCreate(1).instance.value).toBe(1);
    expect(Rating.tryCreate(5).instance.value).toBe(5);
    expect(Rating.create(4).value).toBe(4);
  });
});

describe('TotalPages', () => {
  test('total pages 1 to TOTAL_PAGES_MAX', () => {
    expect(TotalPages.tryCreate(0).errors).toEqual(['TOTAL_PAGES_INVALID']);
    expect(TotalPages.tryCreate(-5).errors).toEqual(['TOTAL_PAGES_INVALID']);
    expect(TotalPages.tryCreate(10.5).errors).toEqual(['TOTAL_PAGES_INVALID']);
    expect(TotalPages.tryCreate(TOTAL_PAGES_MAX + 1).errors).toEqual(['TOTAL_PAGES_INVALID']);
    expect(TotalPages.tryCreate(1).instance.value).toBe(1);
    expect(TotalPages.create(TOTAL_PAGES_MAX).value).toBe(TOTAL_PAGES_MAX);
  });
});

describe('ReadingNotes', () => {
  test('notes over the limit', () =>
    expect(ReadingNotes.tryCreate('a'.repeat(10001)).errors).toEqual(['NOTES_TOO_LONG']));

  test('trims whitespace and allows up to NOTES_MAX_LENGTH', () => {
    expect(ReadingNotes.create('  Great pacing  ').value).toBe('Great pacing');
    expect(ReadingNotes.tryCreate('a'.repeat(10000)).isOk).toBe(true);
    expect(ReadingNotes.tryCreate('   ').instance.value).toBe('');
  });
});

describe('ReadingDate', () => {
  test('reading date refuses a bare year', () =>
    expect(ReadingDate.tryCreate('2026').errors).toEqual(['READING_DATE_PRECISION_INVALID']));

  test('passes INVALID_PARTIAL_DATE through for malformed dates', () => {
    expect(ReadingDate.tryCreate('not-a-date').errors).toEqual(['INVALID_PARTIAL_DATE']);
    expect(ReadingDate.tryCreate('2026-13').errors).toEqual(['INVALID_PARTIAL_DATE']);
    expect(ReadingDate.tryCreate('2023-02-29').errors).toEqual(['INVALID_PARTIAL_DATE']);
    expect(ReadingDate.tryCreate(123 as unknown as string).errors).toEqual(['INVALID_PARTIAL_DATE']);
  });

  test('rebuilds from storage for day and month precisions', () => {
    expect(ReadingDate.fromStorage('2024-02-01', 'month').instance.value).toBe('2024-02');
    expect(ReadingDate.fromStorage('2024-02-15', 'day').instance.value).toBe('2024-02-15');
    expect(ReadingDate.fromStorage('2024-02-01', 'year' as unknown as 'month').errors).toEqual([
      'READING_DATE_PRECISION_INVALID',
    ]);
    expect(ReadingDate.fromStorage('bad', 'day').errors).toEqual(['INVALID_PARTIAL_DATE']);
  });

  test('exposes precision, firstDay, lastDay and year', () => {
    const day = ReadingDate.create('2024-03-15');
    expect(day.precision).toBe('day');
    expect(day.firstDay).toBe('2024-03-15');
    expect(day.lastDay).toBe('2024-03-15');
    expect(day.year).toBe(2024);

    const leapFeb = ReadingDate.create('2024-02');
    expect(leapFeb.precision).toBe('month');
    expect(leapFeb.firstDay).toBe('2024-02-01');
    expect(leapFeb.lastDay).toBe('2024-02-29');
    expect(leapFeb.year).toBe(2024);
  });

  test('a month ends on its last day', () => expect(ReadingDate.create('2024-02').lastDay).toBe('2024-02-29'));

  test('future means after tomorrow in UTC', () => {
    const now = new Date('2026-12-07T23:30:00Z');
    expect(ReadingDate.create('2026-12-08').isInFutureOf(now)).toBe(false);
    expect(ReadingDate.create('2026-12-09').isInFutureOf(now)).toBe(true);
    expect(ReadingDate.create('2027-01').isInFutureOf(now)).toBe(true);
    expect(ReadingDate.create('2026-12').isInFutureOf(now)).toBe(false);
  });
});
