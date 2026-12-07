import { Result, Text } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { AUTHOR_NAME_MAX_LENGTH } from '../../catalog.constant';

export class AuthorName extends Text {
  protected static override readonly TOO_SHORT: string = CatalogErrors.AUTHOR_NAME_TOO_SHORT;
  protected static override readonly TOO_LONG: string = CatalogErrors.AUTHOR_NAME_TOO_LONG;
  protected static override readonly DEFAULT_MIN_LENGTH: number = 1;
  protected static override readonly DEFAULT_MAX_LENGTH: number = AUTHOR_NAME_MAX_LENGTH;

  public static override tryCreate(value: string): Result<AuthorName> {
    return super.tryCreate(value) as Result<AuthorName>;
  }
}
