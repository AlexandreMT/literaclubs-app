import { Result, ValueObject, ValueObjectConfig } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { PAGE_COUNT_MAX } from '../../catalog.constant';

export class PageCount extends ValueObject<number, ValueObjectConfig> {
  private constructor(value: number) {
    super(value);
  }

  static create(value: number): PageCount {
    const result = PageCount.tryCreate(value);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(value: number): Result<PageCount> {
    const valid = Number.isInteger(value) && value >= 1 && value <= PAGE_COUNT_MAX;
    return valid ? Result.ok(new PageCount(value)) : Result.fail(CatalogErrors.EDITION_PAGE_COUNT_INVALID);
  }
}
