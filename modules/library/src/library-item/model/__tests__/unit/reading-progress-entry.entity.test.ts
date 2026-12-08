import { LibraryErrors, ReadingProgressEntry, ReadingProgressSource } from '../../../../index';

const READING_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
const RECORDED_AT = new Date('2026-12-08T01:30:00.000Z');

describe('ReadingProgressEntry', () => {
  test('creates a validated entry with generated id and normalized fields', () => {
    const result = ReadingProgressEntry.tryCreate({
      readingId: READING_ID.toUpperCase(),
      accountId: ACCOUNT_ID.toUpperCase(),
      progress: { kind: 'page', value: 120 },
      totalPages: 320,
      source: ReadingProgressSource.UPDATE,
      recordedAt: RECORDED_AT,
      localDate: '2026-12-07',
    });

    expect(result.isOk).toBe(true);
    const entry = result.instance;
    expect(entry.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(entry.readingId).toBe(READING_ID);
    expect(entry.accountId).toBe(ACCOUNT_ID);
    expect(entry.progress).toEqual({ kind: 'page', value: 120 });
    expect(entry.totalPages).toBe(320);
    expect(entry.source).toBe(ReadingProgressSource.UPDATE);
    expect(entry.recordedAt.toISOString()).toBe(RECORDED_AT.toISOString());
    expect(entry.localDate).toBe('2026-12-07');
  });

  test('allows optional totalPages and zero progress', () => {
    const entry = ReadingProgressEntry.create({
      readingId: READING_ID,
      accountId: ACCOUNT_ID,
      progress: { kind: 'percent', value: 0 },
      source: ReadingProgressSource.UNDO,
      recordedAt: RECORDED_AT,
      localDate: '2026-12-07',
    });

    expect(entry.progress).toEqual({ kind: 'percent', value: 0 });
    expect(entry.totalPages).toBeUndefined();
  });

  test('rejects invalid ids, progress, totalPages, source, recordedAt, and localDate', () => {
    const base = {
      readingId: READING_ID,
      accountId: ACCOUNT_ID,
      progress: { kind: 'page' as const, value: 40 },
      totalPages: 200,
      source: ReadingProgressSource.EDIT,
      recordedAt: RECORDED_AT,
      localDate: '2026-12-07',
    };

    expect(ReadingProgressEntry.tryCreate({ ...base, readingId: '' }).errors).toEqual(['INVALID_ID']);
    expect(ReadingProgressEntry.tryCreate({ ...base, accountId: 'bad' }).errors).toEqual(['INVALID_ID']);
    expect(ReadingProgressEntry.tryCreate({ ...base, progress: { kind: 'percent', value: 101 } }).errors).toEqual([
      LibraryErrors.PROGRESS_INVALID,
    ]);
    expect(ReadingProgressEntry.tryCreate({ ...base, totalPages: 0 }).errors).toEqual([
      LibraryErrors.TOTAL_PAGES_INVALID,
    ]);
    expect(ReadingProgressEntry.tryCreate({ ...base, source: 'manual' as ReadingProgressSource }).errors).toEqual([
      LibraryErrors.PROGRESS_INVALID,
    ]);
    expect(ReadingProgressEntry.tryCreate({ ...base, recordedAt: new Date('invalid') }).errors).toEqual([
      LibraryErrors.PROGRESS_INVALID,
    ]);
    expect(ReadingProgressEntry.tryCreate({ ...base, localDate: '2026-02-30' }).errors).toEqual(['INVALID_DATE_ONLY']);
  });
});
