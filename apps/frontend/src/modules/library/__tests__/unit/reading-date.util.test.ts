import { expect, test } from 'vitest';
import {
  formatReadingInputDate,
  localTodayBrDate,
  localTodayIsoDate,
  parseFinishedDateInput,
  parseReadingDateInput,
} from '../../data/reading-date.util';

test('localTodayIsoDate and localTodayBrDate use local calendar getters rather than UTC toISOString', () => {
  // Simulate 23:30 in UTC-3 where local date is Dec 7 while toISOString() is Dec 8.
  const fakeLocalMidnightDiff = new Date(2026, 11, 7, 23, 30, 0);
  Object.defineProperty(fakeLocalMidnightDiff, 'toISOString', {
    value: () => '2026-12-08T02:30:00.000Z',
  });

  expect(localTodayIsoDate(fakeLocalMidnightDiff)).toBe('2026-12-07');
  expect(localTodayBrDate(fakeLocalMidnightDiff)).toBe('07/12/2026');
});

test('parseFinishedDateInput handles blank, required blank, Brazilian dates, ISO dates, invalid dates, and future dates', () => {
  const now = new Date(Date.UTC(2026, 11, 8, 12, 0, 0));

  expect(parseFinishedDateInput('', now)).toEqual({ ok: true, value: undefined });
  expect(parseFinishedDateInput('   ', now)).toEqual({ ok: true, value: undefined });
  expect(parseFinishedDateInput('', now, { required: true })).toEqual({
    ok: false,
    code: 'READING_FINISH_DATE_REQUIRED',
  });
  expect(parseFinishedDateInput('   ', now, { required: true })).toEqual({
    ok: false,
    code: 'READING_FINISH_DATE_REQUIRED',
  });
  expect(parseFinishedDateInput('28/11/2026', now)).toEqual({ ok: true, value: '2026-11-28' });
  expect(parseFinishedDateInput('5/2026', now)).toEqual({ ok: true, value: '2026-05' });
  expect(parseFinishedDateInput('2026-11-28', now)).toEqual({ ok: true, value: '2026-11-28' });
  expect(parseFinishedDateInput('2026-10', now)).toEqual({ ok: true, value: '2026-10' });

  expect(parseFinishedDateInput('2026', now)).toEqual({ ok: false, code: 'READING_DATE_PRECISION_INVALID' });
  expect(parseFinishedDateInput('31/02/2026', now)).toEqual({ ok: false, code: 'INVALID_PARTIAL_DATE' });
  expect(parseFinishedDateInput('2099-01-01', now)).toEqual({ ok: false, code: 'READING_DATE_IN_FUTURE' });
});

test('parseReadingDateInput supports custom requiredCode and formatReadingInputDate formats ISO partial dates to BR', () => {
  const now = new Date(Date.UTC(2026, 11, 8, 12, 0, 0));

  expect(parseReadingDateInput('', now, { requiredCode: 'READING_START_REQUIRED' })).toEqual({
    ok: false,
    code: 'READING_START_REQUIRED',
  });
  expect(parseReadingDateInput('03/2009', now)).toEqual({ ok: true, value: '2009-03' });
  expect(formatReadingInputDate('2026-11-15')).toBe('15/11/2026');
  expect(formatReadingInputDate('2009-03')).toBe('03/2009');
  expect(formatReadingInputDate(undefined)).toBe('');
});
