import { Result, Text } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { PUBLISHER_NAME_MAX_LENGTH } from '../../catalog.constant';

export class PublisherName extends Text {
  protected static override readonly TOO_LONG: string = CatalogErrors.EDITION_PUBLISHER_TOO_LONG;
  protected static override readonly DEFAULT_MAX_LENGTH: number = PUBLISHER_NAME_MAX_LENGTH;

  public static override tryCreate(value: string): Result<PublisherName> {
    return super.tryCreate(value) as Result<PublisherName>;
  }
}
