import { LibraryErrors, ReadingDate } from '@literaclubs/library';

/** Formats today's date as `YYYY-MM-DD` in the viewer's local timezone (never UTC). */
export function localTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Formats today's date as `dd/mm/yyyy` in the viewer's local timezone for pre-filled date inputs. */
export function localTodayBrDate(now: Date = new Date()): string {
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  return `${day}/${month}/${year}`;
}

/** Formats a stored `YYYY-MM-DD` or `YYYY-MM` reading date as `dd/mm/yyyy` or `mm/yyyy` for editing inputs. */
export function formatReadingInputDate(isoDate?: string): string {
  if (!isoDate) return '';
  const dayMatch = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dayMatch) {
    return `${dayMatch[3]}/${dayMatch[2]}/${dayMatch[1]}`;
  }
  const monthMatch = isoDate.match(/^(\d{4})-(\d{2})$/);
  if (monthMatch) {
    return `${monthMatch[2]}/${monthMatch[1]}`;
  }
  return isoDate;
}

/**
 * Parses a reading date (`dd/mm/yyyy`, `mm/yyyy`, `YYYY-MM-DD`, or `YYYY-MM`).
 * Blank input resolves to `undefined` unless `options.requiredCode` is provided.
 */
export function parseReadingDateInput(
  raw: string,
  now: Date = new Date(),
  options?: { requiredCode?: string },
): { ok: true; value?: string } | { ok: false; code: string } {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return options?.requiredCode ? { ok: false, code: options.requiredCode } : { ok: true, value: undefined };
  }

  const brMonthMatch = trimmed.match(/^(\d{1,2})\/(\d{4})$/);
  const brDayMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const normalized = brMonthMatch
    ? `${brMonthMatch[2]}-${brMonthMatch[1].padStart(2, '0')}`
    : brDayMatch
      ? `${brDayMatch[3]}-${brDayMatch[2].padStart(2, '0')}-${brDayMatch[1].padStart(2, '0')}`
      : trimmed;

  const parsed = ReadingDate.tryCreate(normalized);
  if (parsed.isFailure) {
    return { ok: false, code: parsed.errors?.[0] ?? 'INVALID_PARTIAL_DATE' };
  }

  if (parsed.instance.isInFutureOf(now)) {
    return { ok: false, code: LibraryErrors.READING_DATE_IN_FUTURE };
  }

  return { ok: true, value: parsed.instance.value };
}

/**
 * Parses a finished-reading date (`dd/mm/yyyy`, `mm/yyyy`, `YYYY-MM-DD`, or `YYYY-MM`).
 * Blank input resolves to `undefined` unless `options.required` is true.
 */
export function parseFinishedDateInput(
  raw: string,
  now: Date = new Date(),
  options?: { required?: boolean },
): { ok: true; value?: string } | { ok: false; code: string } {
  return parseReadingDateInput(
    raw,
    now,
    options?.required ? { requiredCode: LibraryErrors.READING_FINISH_DATE_REQUIRED } : undefined,
  );
}
