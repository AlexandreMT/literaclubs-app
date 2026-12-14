import { Result, Text } from '@literaclubs/shared';
import { CLUB_NAME_MAX_LENGTH } from '../../club.constant';
import { ClubErrors } from '../../club.errors';

export class ClubName extends Text {
  protected static override readonly TOO_SHORT: string = ClubErrors.CLUB_NAME_TOO_SHORT;
  protected static override readonly TOO_LONG: string = ClubErrors.CLUB_NAME_TOO_LONG;
  protected static override readonly DEFAULT_MIN_LENGTH: number = 1;
  protected static override readonly DEFAULT_MAX_LENGTH: number = CLUB_NAME_MAX_LENGTH;

  public static override tryCreate(value: string): Result<ClubName> {
    return super.tryCreate(value) as Result<ClubName>;
  }
}
