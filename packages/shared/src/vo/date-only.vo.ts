import { Result, ValueObject, ValueObjectConfig } from '../base';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export type DateOnlyInput = string | Date;

export class DateOnly extends ValueObject<string, ValueObjectConfig> {
  private static readonly INVALID_DATE_ONLY = 'INVALID_DATE_ONLY';

  private constructor(value: string, config?: ValueObjectConfig) {
    super(value, config);
  }

  get asDate(): Date {
    return new Date(`${this.value}T00:00:00.000Z`);
  }

  /** Calendar arithmetic on whole days (negative goes back); no time zone is involved. */
  public addDays(days: number): DateOnly {
    const shifted = new Date(this.asDate.getTime() + days * MILLISECONDS_PER_DAY);
    return DateOnly.create(shifted);
  }

  public static create(value: DateOnlyInput, config?: ValueObjectConfig): DateOnly {
    const result = DateOnly.tryCreate(value, config);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  public static tryCreate(value: DateOnlyInput, config?: ValueObjectConfig): Result<DateOnly> {
    try {
      const normalizedValue = DateOnly.normalize(value);
      return Result.ok(new DateOnly(normalizedValue, config));
    } catch (error: unknown) {
      return Result.fail(error instanceof Error ? error.message : DateOnly.INVALID_DATE_ONLY);
    }
  }

  private static normalize(value: DateOnlyInput): string {
    if (value instanceof Date) {
      if (Number.isNaN(value.getTime())) {
        throw new Error(DateOnly.INVALID_DATE_ONLY);
      }

      return value.toISOString().slice(0, 10);
    }

    const rawValue = value?.trim();
    if (!rawValue) {
      throw new Error(DateOnly.INVALID_DATE_ONLY);
    }

    // A calendar date is the day as written: a time or offset after it is ignored, never converted
    // to UTC, or "2026-12-03T22:00-03:00" would become 2026-12-04.
    const dateMatch = rawValue.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/);
    if (!dateMatch) {
      throw new Error(DateOnly.INVALID_DATE_ONLY);
    }

    const [, yearValue, monthValue, dayValue] = dateMatch;
    const year = Number(yearValue);
    const month = Number(monthValue);
    const day = Number(dayValue);
    const normalizedDate = new Date(Date.UTC(year, month - 1, day));
    const isExactDate =
      normalizedDate.getUTCFullYear() === year &&
      normalizedDate.getUTCMonth() === month - 1 &&
      normalizedDate.getUTCDate() === day;

    if (!isExactDate) {
      throw new Error(DateOnly.INVALID_DATE_ONLY);
    }

    return `${yearValue}-${monthValue}-${dayValue}`;
  }
}
