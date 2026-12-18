import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LibraryErrors, ReadingProgress, ReadingStatus, TOTAL_PAGES_MAX } from '@literaclubs/library';
import { v } from '@/shared/components/form/validator';
import ptBR from '../../../../../messages/pt-BR.json';
import {
  createReadingFormSchema,
  validatePastReadingDates,
  validateProgressInput,
  type ReadingFormData,
} from '../../data/reading-form.schema';

const NOW = new Date(Date.UTC(2026, 11, 8, 12, 0, 0));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  document.documentElement.lang = '';
  vi.useRealTimers();
});

async function runReadingResolver(values: Partial<ReadingFormData>, status: ReadingStatus = ReadingStatus.READING) {
  const schema = createReadingFormSchema({ status, now: () => NOW });
  const resolver = v.resolver(schema);
  return resolver(
    {
      progressKind: 'page',
      progressValue: '',
      totalPages: '',
      startedOn: '',
      finishedOn: '',
      ...values,
    },
    {},
    { shouldUseNativeValidation: false, fields: {} },
  );
}

describe('readingFormSchema', () => {
  test('page progress above total pages is refused before sending', async () => {
    const result = await runReadingResolver({
      progressKind: 'page',
      progressValue: '300',
      totalPages: '256',
      startedOn: '12/11/2026',
    });

    expect(result.errors.progressValue?.message).toBe(ptBR.errors.PROGRESS_PAGE_OVER_TOTAL);
  });

  test('page progress without totalPages fails PROGRESS_PAGE_NEEDS_TOTAL', async () => {
    const result = await runReadingResolver({
      progressKind: 'page',
      progressValue: '50',
      totalPages: '',
      startedOn: '12/11/2026',
    });

    expect(result.errors.progressValue?.message).toBe(ptBR.errors.PROGRESS_PAGE_NEEDS_TOTAL);
  });

  test('page progress validates through ReadingProgress.tryCreate (accepts 0, rejects negative, decimal, or unsafe integers)', async () => {
    const spy = vi.spyOn(ReadingProgress, 'tryCreate');

    const zeroOk = await runReadingResolver({
      progressKind: 'page',
      progressValue: '0',
      totalPages: '256',
      startedOn: '12/11/2026',
    });
    expect(zeroOk.errors).toEqual({});
    expect(spy).toHaveBeenCalledWith({ kind: 'page', value: 0 });

    const pageOk = await runReadingResolver({
      progressKind: 'page',
      progressValue: '120',
      totalPages: '256',
      startedOn: '12/11/2026',
    });
    expect(pageOk.errors).toEqual({});
    expect(spy).toHaveBeenCalledWith({ kind: 'page', value: 120 });

    for (const invalid of ['-1', '12.5', 'abc', '99999999999999999999']) {
      const res = await runReadingResolver({
        progressKind: 'page',
        progressValue: invalid,
        totalPages: '256',
        startedOn: '12/11/2026',
      });
      expect(res.errors.progressValue?.message).toBe(ptBR.errors.PROGRESS_INVALID);
    }

    spy.mockRestore();
  });

  test('percent progress accepts 0..100 without totalPages and rejects values outside range or decimals', async () => {
    const ok = await runReadingResolver({
      progressKind: 'percent',
      progressValue: '100',
      totalPages: '',
      startedOn: '12/11/2026',
    });
    expect(ok.errors).toEqual({});

    const over = await runReadingResolver({
      progressKind: 'percent',
      progressValue: '101',
      startedOn: '12/11/2026',
    });
    expect(over.errors.progressValue?.message).toBe(ptBR.errors.PROGRESS_INVALID);

    const negative = await runReadingResolver({
      progressKind: 'percent',
      progressValue: '-5',
      startedOn: '12/11/2026',
    });
    expect(negative.errors.progressValue?.message).toBe(ptBR.errors.PROGRESS_INVALID);
  });

  test('validates totalPages bounds 1..TOTAL_PAGES_MAX', async () => {
    const zero = await runReadingResolver({ totalPages: '0', startedOn: '12/11/2026' });
    expect(zero.errors.totalPages?.message).toBe(ptBR.errors.TOTAL_PAGES_INVALID);

    const overMax = await runReadingResolver({
      totalPages: String(TOTAL_PAGES_MAX + 1),
      startedOn: '12/11/2026',
    });
    expect(overMax.errors.totalPages?.message).toBe(ptBR.errors.TOTAL_PAGES_INVALID);

    const valid = await runReadingResolver({
      totalPages: String(TOTAL_PAGES_MAX),
      startedOn: '12/11/2026',
    });
    expect(valid.errors).toEqual({});
  });

  test('validates reading dates: future dates, out-of-order dates, and required dates by status', async () => {
    const future = await runReadingResolver({
      startedOn: '01/01/2099',
    });
    expect(future.errors.startedOn?.message).toBe(ptBR.errors.READING_DATE_IN_FUTURE);

    const outOfOrder = await runReadingResolver(
      {
        startedOn: '20/11/2026',
        finishedOn: '10/11/2026',
      },
      ReadingStatus.FINISHED,
    );
    expect(outOfOrder.errors.finishedOn?.message).toBe(ptBR.errors.READING_DATES_OUT_OF_ORDER);

    const missingStartForActive = await runReadingResolver({ startedOn: '' }, ReadingStatus.READING);
    expect(missingStartForActive.errors.startedOn?.message).toBe(ptBR.errors.READING_START_REQUIRED);

    const missingFinishForFinishedWithStart = await runReadingResolver(
      { startedOn: '03/2009', finishedOn: '' },
      ReadingStatus.FINISHED,
    );
    expect(missingFinishForFinishedWithStart.errors.finishedOn?.message).toBe(ptBR.errors.READING_FINISH_DATE_REQUIRED);

    const monthYearOrder = await runReadingResolver(
      { startedOn: '03/2009', finishedOn: '04/2009' },
      ReadingStatus.FINISHED,
    );
    expect(monthYearOrder.errors).toEqual({});
    expect(monthYearOrder.values).toMatchObject({ startedOn: '2009-03', finishedOn: '2009-04' });
  });
});

describe('validateProgressInput', () => {
  test('validates quick progress updates for page and percent modes', () => {
    expect(validateProgressInput({ kind: 'page', rawValue: '206', totalPages: 264 })).toEqual({
      ok: true,
      progress: { kind: 'page', value: 206 },
    });
    expect(validateProgressInput({ kind: 'page', rawValue: '300', totalPages: 264 })).toEqual({
      ok: false,
      code: LibraryErrors.PROGRESS_PAGE_OVER_TOTAL,
    });
    expect(validateProgressInput({ kind: 'page', rawValue: '10', totalPages: undefined })).toEqual({
      ok: false,
      code: LibraryErrors.PROGRESS_PAGE_NEEDS_TOTAL,
    });
    expect(validateProgressInput({ kind: 'percent', rawValue: '45' })).toEqual({
      ok: true,
      progress: { kind: 'percent', value: 45 },
    });
    expect(validateProgressInput({ kind: 'percent', rawValue: '120' })).toEqual({
      ok: false,
      code: LibraryErrors.PROGRESS_INVALID,
    });
    expect(validateProgressInput({ kind: 'page', rawValue: '', totalPages: 264 })).toEqual({
      ok: false,
      code: LibraryErrors.PROGRESS_INVALID,
    });
  });
});

describe('validatePastReadingDates', () => {
  test('accepts month/year, full day, or undated, and rejects out-of-order or startedOn without finishedOn', () => {
    expect(
      validatePastReadingDates({ startedOnRaw: '03/2009', finishedOnRaw: '04/2009', undated: false, now: NOW }),
    ).toEqual({
      ok: true,
      startedOn: '2009-03',
      finishedOn: '2009-04',
    });

    expect(validatePastReadingDates({ startedOnRaw: '03/2009', finishedOnRaw: '', undated: true, now: NOW })).toEqual({
      ok: true,
      startedOn: undefined,
      finishedOn: undefined,
    });

    expect(validatePastReadingDates({ startedOnRaw: '03/2009', finishedOnRaw: '', undated: false, now: NOW })).toEqual({
      ok: false,
      field: 'finishedOn',
      code: LibraryErrors.READING_FINISH_DATE_REQUIRED,
    });

    expect(
      validatePastReadingDates({ startedOnRaw: '05/2009', finishedOnRaw: '04/2009', undated: false, now: NOW }),
    ).toEqual({
      ok: false,
      field: 'finishedOn',
      code: LibraryErrors.READING_DATES_OUT_OF_ORDER,
    });
  });
});
