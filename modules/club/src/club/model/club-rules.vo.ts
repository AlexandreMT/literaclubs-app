import { Result, Text } from '@literaclubs/shared';
import { CLUB_RULES_MAX_LENGTH } from '../../club.constant';
import { ClubErrors } from '../../club.errors';

export class ClubRules extends Text {
  protected static override readonly TOO_LONG: string = ClubErrors.CLUB_RULES_TOO_LONG;
  protected static override readonly DEFAULT_MIN_LENGTH: number = 0;
  protected static override readonly DEFAULT_MAX_LENGTH: number = CLUB_RULES_MAX_LENGTH;

  public static override tryCreate(value: string): Result<ClubRules> {
    return super.tryCreate(value) as Result<ClubRules>;
  }
}
