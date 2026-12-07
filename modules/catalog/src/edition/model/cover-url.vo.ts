import { Result, Url, ValueObject, ValueObjectConfig } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';

/** The address of a cover image; only https, so a cover never loads as mixed content. */
export class CoverUrl extends ValueObject<string, ValueObjectConfig> {
  private constructor(value: string) {
    super(value);
  }

  static tryCreate(value: string): Result<CoverUrl> {
    const url = typeof value === 'string' ? Url.tryCreate(value) : undefined;
    if (url === undefined || url.isFailure || url.instance.protocol !== 'https:') {
      return Result.fail(CatalogErrors.EDITION_COVER_URL_INVALID);
    }
    return Result.ok(new CoverUrl(url.instance.value));
  }
}
