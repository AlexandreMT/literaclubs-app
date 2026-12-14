import { Result, Text } from '@literaclubs/shared';
import { CLUB_AUDIENCE_MAX_LENGTH } from '../../club.constant';
import { ClubErrors } from '../../club.errors';

export class ClubAudience extends Text {
  protected static override readonly TOO_LONG: string = ClubErrors.CLUB_AUDIENCE_TOO_LONG;
  protected static override readonly DEFAULT_MIN_LENGTH: number = 0;
  protected static override readonly DEFAULT_MAX_LENGTH: number = CLUB_AUDIENCE_MAX_LENGTH;

  public static override tryCreate(value: string): Result<ClubAudience> {
    return super.tryCreate(value) as Result<ClubAudience>;
  }
}
