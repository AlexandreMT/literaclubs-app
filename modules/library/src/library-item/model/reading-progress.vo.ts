import { Result, ValueObject, ValueObjectConfig } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';

export type ProgressValue = { kind: 'page' | 'percent'; value: number };

const PERCENT_MAX = 100;

export class ReadingProgress extends ValueObject<ProgressValue, ValueObjectConfig> {
  private constructor(value: ProgressValue) {
    super(value);
  }

  static create(value: ProgressValue): ReadingProgress {
    const result = ReadingProgress.tryCreate(value);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(value: ProgressValue): Result<ReadingProgress> {
    if (!value || typeof value !== 'object') {
      return Result.fail(LibraryErrors.PROGRESS_INVALID);
    }

    const { kind, value: amount } = value;
    if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 0) {
      return Result.fail(LibraryErrors.PROGRESS_INVALID);
    }

    if (kind === 'page') {
      return Result.ok(new ReadingProgress({ kind, value: amount }));
    }

    if (kind === 'percent' && amount <= PERCENT_MAX) {
      return Result.ok(new ReadingProgress({ kind, value: amount }));
    }

    return Result.fail(LibraryErrors.PROGRESS_INVALID);
  }

  get kind(): 'page' | 'percent' {
    return this.value.kind;
  }

  equals(other: ReadingProgress): boolean {
    return this.value.kind === other.value.kind && this.value.value === other.value.value;
  }
}
