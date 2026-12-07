import { Result, Text } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { EDITION_SUBTITLE_MAX_LENGTH } from '../../catalog.constant';

export class EditionSubtitle extends Text {
  protected static override readonly TOO_LONG: string = CatalogErrors.EDITION_SUBTITLE_TOO_LONG;
  protected static override readonly DEFAULT_MAX_LENGTH: number = EDITION_SUBTITLE_MAX_LENGTH;

  public static override tryCreate(value: string): Result<EditionSubtitle> {
    return super.tryCreate(value) as Result<EditionSubtitle>;
  }
}
