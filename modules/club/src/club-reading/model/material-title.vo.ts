import { Result, Text } from '@literaclubs/shared';
import { CLUB_READING_MATERIAL_TITLE_MAX_LENGTH } from '../../club.constant';
import { ClubErrors } from '../../club.errors';

export class MaterialTitle extends Text {
  protected static override readonly TOO_SHORT: string = ClubErrors.CLUB_READING_MATERIAL_TITLE_REQUIRED;
  protected static override readonly TOO_LONG: string = ClubErrors.CLUB_READING_MATERIAL_TITLE_TOO_LONG;
  protected static override readonly DEFAULT_MIN_LENGTH: number = 1;
  protected static override readonly DEFAULT_MAX_LENGTH: number = CLUB_READING_MATERIAL_TITLE_MAX_LENGTH;

  public static override tryCreate(value: string): Result<MaterialTitle> {
    return super.tryCreate(value) as Result<MaterialTitle>;
  }
}
