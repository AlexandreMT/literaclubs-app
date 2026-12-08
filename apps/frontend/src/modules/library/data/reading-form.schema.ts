import {
  LibraryErrors,
  type ProgressValue,
  ReadingPeriod,
  ReadingProgress,
  ReadingStatus,
  TotalPages,
} from '@literaclubs/library';
import { Result } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';
import { getMessage } from '@/shared/i18n';
import { parseReadingDateInput } from './reading-date.util';

const PROGRESS_MODES = ['page', 'percent'] as const;

export type ProgressMode = ProgressValue['kind'];

export function parseIntegerField(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === '' || !/^\d+$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

const ProgressModeField = {
  tryCreate(raw: ProgressMode): Result<{ value: ProgressMode }> {
    if (typeof raw === 'string' && (PROGRESS_MODES as readonly string[]).includes(raw)) {
      return Result.ok({ value: raw as ProgressMode });
    }
    return Result.fail(LibraryErrors.PROGRESS_INVALID);
  },
};

const ProgressIntegerField = {
  tryCreate(raw: string): Result<{ value: string }> {
    if (typeof raw !== 'string') return Result.fail(LibraryErrors.PROGRESS_INVALID);
    const parsed = parseIntegerField(raw);
    if (parsed === undefined || parsed < 0) {
      return Result.fail(LibraryErrors.PROGRESS_INVALID);
    }
    return Result.ok({ value: String(parsed) });
  },
};

const TotalPagesField = {
  tryCreate(raw: string): Result<{ value: string }> {
    if (typeof raw !== 'string') return Result.fail(LibraryErrors.TOTAL_PAGES_INVALID);
    const parsed = parseIntegerField(raw);
    if (parsed === undefined) return Result.fail(LibraryErrors.TOTAL_PAGES_INVALID);
    const validated = TotalPages.tryCreate(parsed);
    if (validated.isFailure) return Result.fail(validated.errors!);
    return Result.ok({ value: String(validated.instance.value) });
  },
};

function makeDateField(now: () => Date) {
  return {
    tryCreate(raw: string): Result<{ value: string }> {
      if (typeof raw !== 'string') return Result.fail('INVALID_PARTIAL_DATE');
      const parsed = parseReadingDateInput(raw, now());
      if (!parsed.ok) return Result.fail(parsed.code);
      if (parsed.value === undefined) return Result.fail('INVALID_PARTIAL_DATE');
      return Result.ok({ value: parsed.value });
    },
  };
}

/** Validates a standalone progress input (page or percent) before submitting `PUT /library/readings/:id/progress`. */
export function validateProgressInput(input: {
  kind: ProgressMode;
  rawValue: string;
  totalPages?: number;
  allowEmpty?: boolean;
}): { ok: true; progress: ProgressValue | null } | { ok: false; code: string } {
  const trimmed = input.rawValue.trim();
  if (trimmed === '') {
    return input.allowEmpty ? { ok: true, progress: null } : { ok: false, code: LibraryErrors.PROGRESS_INVALID };
  }

  const parsedNumber = parseIntegerField(trimmed);
  if (parsedNumber === undefined) {
    return { ok: false, code: LibraryErrors.PROGRESS_INVALID };
  }

  const parsedProgress = ReadingProgress.tryCreate({ kind: input.kind, value: parsedNumber });
  if (parsedProgress.isFailure) {
    return { ok: false, code: parsedProgress.errors?.[0] ?? LibraryErrors.PROGRESS_INVALID };
  }

  if (input.kind === 'page') {
    if (input.totalPages === undefined) {
      return { ok: false, code: LibraryErrors.PROGRESS_PAGE_NEEDS_TOTAL };
    }
    if (parsedNumber > input.totalPages) {
      return { ok: false, code: LibraryErrors.PROGRESS_PAGE_OVER_TOTAL };
    }
  }

  return { ok: true, progress: parsedProgress.instance.value };
}

/** Validates started/finished dates (or undated) for `PastReadingDialog` before calling `recordPastReadingAction`. */
export function validatePastReadingDates(input: {
  startedOnRaw: string;
  finishedOnRaw: string;
  undated: boolean;
  now?: Date;
}):
  | { ok: true; startedOn?: string; finishedOn?: string }
  | { ok: false; field: 'startedOn' | 'finishedOn'; code: string } {
  if (input.undated) {
    return { ok: true };
  }

  const referenceDate = input.now ?? new Date();
  const started = parseReadingDateInput(input.startedOnRaw, referenceDate);
  if (!started.ok) {
    return { ok: false, field: 'startedOn', code: started.code };
  }

  const finished = parseReadingDateInput(input.finishedOnRaw, referenceDate);
  if (!finished.ok) {
    return { ok: false, field: 'finishedOn', code: finished.code };
  }

  if (started.value !== undefined && finished.value === undefined) {
    return { ok: false, field: 'finishedOn', code: LibraryErrors.READING_FINISH_DATE_REQUIRED };
  }

  if (!ReadingPeriod.isOrdered(started.value, finished.value)) {
    return { ok: false, field: 'finishedOn', code: LibraryErrors.READING_DATES_OUT_OF_ORDER };
  }

  return {
    ok: true,
    ...(started.value !== undefined ? { startedOn: started.value } : {}),
    ...(finished.value !== undefined ? { finishedOn: finished.value } : {}),
  };
}

/** Builds the `v`-powered form schema for editing a reading's progress, total pages, and dates. */
export function createReadingFormSchema(options?: { status?: ReadingStatus; now?: () => Date }) {
  const clock = options?.now ?? (() => new Date());
  const DateField = makeDateField(clock);
  const status = options?.status;

  return v
    .defineObject({
      progressKind: ProgressModeField,
      progressValue: { vo: ProgressIntegerField, optional: true },
      totalPages: { vo: TotalPagesField, optional: true },
      startedOn: { vo: DateField, optional: true },
      finishedOn: { vo: DateField, optional: true },
    })
    .refine(
      (data) => {
        if (data.progressValue === undefined || data.progressValue === '') return true;
        const parsed = parseIntegerField(data.progressValue);
        return parsed !== undefined && ReadingProgress.tryCreate({ kind: data.progressKind, value: parsed }).isOk;
      },
      { field: 'progressValue', message: getMessage(LibraryErrors.PROGRESS_INVALID) },
    )
    .refine(
      (data) => {
        if (!data.progressValue || data.progressKind !== 'page') return true;
        return data.totalPages !== undefined && data.totalPages !== '';
      },
      { field: 'progressValue', message: getMessage(LibraryErrors.PROGRESS_PAGE_NEEDS_TOTAL) },
    )
    .refine(
      (data) => {
        if (!data.progressValue || data.progressKind !== 'page' || !data.totalPages) return true;
        const page = parseIntegerField(data.progressValue);
        const total = parseIntegerField(data.totalPages);
        return page !== undefined && total !== undefined && page <= total;
      },
      { field: 'progressValue', message: getMessage(LibraryErrors.PROGRESS_PAGE_OVER_TOTAL) },
    )
    .refine(
      (data) => {
        if (status !== ReadingStatus.READING) return true;
        return Boolean(data.startedOn);
      },
      { field: 'startedOn', message: getMessage(LibraryErrors.READING_START_REQUIRED) },
    )
    .refine(
      (data) => {
        if (status !== ReadingStatus.FINISHED || !data.startedOn) return true;
        return Boolean(data.finishedOn);
      },
      { field: 'finishedOn', message: getMessage(LibraryErrors.READING_FINISH_DATE_REQUIRED) },
    )
    .refine((data) => ReadingPeriod.isOrdered(data.startedOn || undefined, data.finishedOn || undefined), {
      field: 'finishedOn',
      message: getMessage(LibraryErrors.READING_DATES_OUT_OF_ORDER),
    });
}

export type ReadingFormData = v.infer<ReturnType<typeof createReadingFormSchema>>;
