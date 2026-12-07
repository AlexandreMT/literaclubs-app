import { Result, Text } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import { WORK_TITLE_MAX_LENGTH } from '../../catalog.constant';

export class EditionTitle extends Text {
  protected static override readonly TOO_SHORT: string = CatalogErrors.EDITION_TITLE_TOO_SHORT;
  protected static override readonly TOO_LONG: string = CatalogErrors.EDITION_TITLE_TOO_LONG;
  protected static override readonly DEFAULT_MIN_LENGTH: number = 1;
  protected static override readonly DEFAULT_MAX_LENGTH: number = WORK_TITLE_MAX_LENGTH;

  public static override tryCreate(value: string): Result<EditionTitle> {
    return super.tryCreate(value) as Result<EditionTitle>;
  }
}
