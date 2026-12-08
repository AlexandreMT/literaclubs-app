import { ReadingPeriod, ReadingStatus } from '../../../../index';
import { aReading } from '../mock/library-item.mock';

describe('ReadingPeriod.isOrdered', () => {
  test('treats missing start or finish as ordered', () => {
    expect(ReadingPeriod.isOrdered(undefined, undefined)).toBe(true);
    expect(ReadingPeriod.isOrdered('2026-03-15', undefined)).toBe(true);
    expect(ReadingPeriod.isOrdered(undefined, '2026-03-15')).toBe(true);
  });

  test('fails when finish lastDay precedes start firstDay', () => {
    expect(ReadingPeriod.isOrdered('2026-03-15', '2026-03-10')).toBe(false);
    expect(ReadingPeriod.isOrdered('2026-03', '2026-02')).toBe(false);
    expect(ReadingPeriod.isOrdered('2026-03', '2026-02-28')).toBe(false);
  });

  test('passes when finish lastDay is on or after start firstDay', () => {
    expect(ReadingPeriod.isOrdered('2026-03-15', '2026-03-15')).toBe(true);
    expect(ReadingPeriod.isOrdered('2026-03-15', '2026-03')).toBe(true);
    expect(ReadingPeriod.isOrdered('2026-03', '2026-03-01')).toBe(true);
    expect(ReadingPeriod.isOrdered('2026-03', '2026-03')).toBe(true);
  });
});

describe('ReadingPeriod.overlaps', () => {
  test('detects overlapping day-precision intervals including open readings', () => {
    const closed = aReading({ status: ReadingStatus.FINISHED, startedOn: '2026-01-01', finishedOn: '2026-01-20' });
    const open = aReading({ status: ReadingStatus.READING, startedOn: '2026-01-10' });
    const nested = aReading({ status: ReadingStatus.FINISHED, startedOn: '2026-01-05', finishedOn: '2026-01-15' });

    expect(ReadingPeriod.overlaps(closed, open)).toBe(true);
    expect(ReadingPeriod.overlaps(open, closed)).toBe(true);
    expect(ReadingPeriod.overlaps(closed, nested)).toBe(true);
  });

  test('allows touching endpoints', () => {
    const first = aReading({ status: ReadingStatus.FINISHED, startedOn: '2026-01-01', finishedOn: '2026-01-20' });
    const touchingOpen = aReading({ status: ReadingStatus.READING, startedOn: '2026-01-20' });
    const touchingClosed = aReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2026-01-20',
      finishedOn: '2026-02-01',
    });

    expect(ReadingPeriod.overlaps(first, touchingOpen)).toBe(false);
    expect(ReadingPeriod.overlaps(first, touchingClosed)).toBe(false);
  });

  test('ignores undated, month-precision, and closed readings without day-precision finish', () => {
    const dayClosed = aReading({ status: ReadingStatus.FINISHED, startedOn: '2026-01-01', finishedOn: '2026-01-20' });
    const monthClosed = aReading({ status: ReadingStatus.FINISHED, startedOn: '2026-01', finishedOn: '2026-01' });
    const mixedStartMonth = aReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2026-01',
      finishedOn: '2026-01-15',
    });
    const mixedFinishMonth = aReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2026-01-10',
      finishedOn: '2026-01',
    });
    const undated = aReading({ status: ReadingStatus.FINISHED });
    const openMonth = aReading({ status: ReadingStatus.READING, startedOn: '2026-01' });
    const abandonedNoEnd = aReading({ status: ReadingStatus.ABANDONED, startedOn: '2026-01-10' });

    expect(ReadingPeriod.overlaps(dayClosed, monthClosed)).toBe(false);
    expect(ReadingPeriod.overlaps(dayClosed, mixedStartMonth)).toBe(false);
    expect(ReadingPeriod.overlaps(dayClosed, mixedFinishMonth)).toBe(false);
    expect(ReadingPeriod.overlaps(dayClosed, undated)).toBe(false);
    expect(ReadingPeriod.overlaps(dayClosed, openMonth)).toBe(false);
    expect(ReadingPeriod.overlaps(dayClosed, abandonedNoEnd)).toBe(false);
  });
});
