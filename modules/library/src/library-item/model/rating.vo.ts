import { Result, ValueObject, ValueObjectConfig } from '@literaclubs/shared';
import { RATING_MAX, RATING_MIN } from '../../library.constant';
import { LibraryErrors } from '../../library.errors';

export class Rating extends ValueObject<number, ValueObjectConfig> {
  private constructor(value: number) {
    super(value);
  }

  static create(value: number): Rating {
    const result = Rating.tryCreate(value);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(value: number): Result<Rating> {
    const valid = typeof value === 'number' && Number.isInteger(value) && value >= RATING_MIN && value <= RATING_MAX;
    return valid ? Result.ok(new Rating(value)) : Result.fail(LibraryErrors.RATING_INVALID);
  }
}
