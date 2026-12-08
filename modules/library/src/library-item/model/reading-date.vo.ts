import { PartialDate, PartialDateErrors, Result, ValueObject, ValueObjectConfig } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';

export type ReadingDatePrecision = 'month' | 'day';

const ISO_DATE_LENGTH = 10;

/** A reading date known to a calendar day or month (`YYYY-MM-DD` or `YYYY-MM`). */
export class ReadingDate extends ValueObject<string, ValueObjectConfig> {
  private constructor(private readonly partial: PartialDate) {
    super(partial.value);
  }

  static create(value: string): ReadingDate {
    const result = ReadingDate.tryCreate(value);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(value: string): Result<ReadingDate> {
    if (typeof value !== 'string') {
      return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
    }

    const partial = PartialDate.tryCreate(value);
    if (partial.isFailure) {
      return Result.fail(partial.errors!);
    }

    if (partial.instance.precision === 'year') {
      return Result.fail(LibraryErrors.READING_DATE_PRECISION_INVALID);
    }

    return Result.ok(new ReadingDate(partial.instance));
  }

  static fromStorage(firstDay: string, precision: ReadingDatePrecision): Result<ReadingDate> {
    if (precision !== 'month' && precision !== 'day') {
      return Result.fail(LibraryErrors.READING_DATE_PRECISION_INVALID);
    }
    const partial = PartialDate.fromStorage(firstDay, precision);
    if (partial.isFailure) {
      return Result.fail(partial.errors!);
    }
    return Result.ok(new ReadingDate(partial.instance));
  }

  get precision(): ReadingDatePrecision {
    return this.partial.precision as ReadingDatePrecision;
  }

  get firstDay(): string {
    return this.partial.firstDay;
  }

  get lastDay(): string {
    if (this.precision === 'day') {
      return this.value;
    }
    const month = Number(this.value.slice(5, 7));
    return new Date(Date.UTC(this.year, month, 0)).toISOString().slice(0, ISO_DATE_LENGTH);
  }

  get year(): number {
    return this.partial.year;
  }

  isInFutureOf(now: Date): boolean {
    const tomorrowUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
      .toISOString()
      .slice(0, ISO_DATE_LENGTH);
    return this.firstDay > tomorrowUtc;
  }
}
