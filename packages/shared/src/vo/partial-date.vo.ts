import { Result, ValueObject, ValueObjectConfig } from '../base';
import { DateOnly } from './date-only.vo';

export type PartialDatePrecision = 'year' | 'month' | 'day';

export const PartialDateErrors = {
  INVALID_PARTIAL_DATE: 'INVALID_PARTIAL_DATE',
} as const;

// A date known to a year, a month or a day, such as a book's publication date. The value is the
// normalized text (`2019`, `2019-03` or `2019-03-05`); the precision is read from its length.
export class PartialDate extends ValueObject<string, ValueObjectConfig> {
  private static readonly YEAR_LENGTH = 4;
  private static readonly MONTH_LENGTH = 7;
  private static readonly MIN_YEAR = 1000;

  private constructor(value: string) {
    super(value);
  }

  public static create(value: string): PartialDate {
    const result = PartialDate.tryCreate(value);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  public static tryCreate(value: string): Result<PartialDate> {
    const match = value.trim().match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
    if (!match) {
      return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
    }

    const [, yearValue, monthValue, dayValue] = match;
    if (Number(yearValue) < PartialDate.MIN_YEAR) {
      return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
    }

    if (monthValue !== undefined && (Number(monthValue) < 1 || Number(monthValue) > 12)) {
      return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
    }

    if (dayValue !== undefined && DateOnly.tryCreate(`${yearValue}-${monthValue}-${dayValue}`).isFailure) {
      return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
    }

    const normalizedValue = [yearValue, monthValue, dayValue].filter((part) => part !== undefined).join('-');
    return Result.ok(new PartialDate(normalizedValue));
  }

  // Rebuilds the value from a stored first day and its precision; the day part is dropped when the
  // precision is coarser, so the stored day is never shown as if it were known.
  public static fromStorage(firstDay: string, precision: PartialDatePrecision): Result<PartialDate> {
    const day = DateOnly.tryCreate(firstDay);
    if (day.isFailure) {
      return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
    }

    const storedDay = day.instance.value;
    const value =
      precision === 'year'
        ? storedDay.slice(0, PartialDate.YEAR_LENGTH)
        : precision === 'month'
          ? storedDay.slice(0, PartialDate.MONTH_LENGTH)
          : storedDay;
    return PartialDate.tryCreate(value);
  }

  get precision(): PartialDatePrecision {
    if (this.value.length === PartialDate.YEAR_LENGTH) return 'year';
    if (this.value.length === PartialDate.MONTH_LENGTH) return 'month';
    return 'day';
  }

  get firstDay(): string {
    switch (this.precision) {
      case 'year':
        return `${this.value}-01-01`;
      case 'month':
        return `${this.value}-01`;
      case 'day':
        return this.value;
    }
  }

  get year(): number {
    return Number(this.value.slice(0, PartialDate.YEAR_LENGTH));
  }
}
