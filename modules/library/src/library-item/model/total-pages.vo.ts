import { Result, ValueObject, ValueObjectConfig } from '@literaclubs/shared';
import { TOTAL_PAGES_MAX } from '../../library.constant';
import { LibraryErrors } from '../../library.errors';

export class TotalPages extends ValueObject<number, ValueObjectConfig> {
  private constructor(value: number) {
    super(value);
  }

  static create(value: number): TotalPages {
    const result = TotalPages.tryCreate(value);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(value: number): Result<TotalPages> {
    const valid = typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= TOTAL_PAGES_MAX;
    return valid ? Result.ok(new TotalPages(value)) : Result.fail(LibraryErrors.TOTAL_PAGES_INVALID);
  }
}
