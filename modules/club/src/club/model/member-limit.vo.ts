import { Result, ValueObject, ValueObjectConfig } from '@literaclubs/shared';
import { CLUB_MEMBER_LIMIT_MAX, CLUB_MEMBER_LIMIT_MIN } from '../../club.constant';
import { ClubErrors } from '../../club.errors';

export class MemberLimit extends ValueObject<number, ValueObjectConfig> {
  private constructor(value: number) {
    super(value);
  }

  static create(value: number): MemberLimit {
    const result = MemberLimit.tryCreate(value);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(value: number): Result<MemberLimit> {
    const valid =
      typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= CLUB_MEMBER_LIMIT_MIN &&
      value <= CLUB_MEMBER_LIMIT_MAX;
    return valid ? Result.ok(new MemberLimit(value)) : Result.fail(ClubErrors.CLUB_MEMBER_LIMIT_INVALID);
  }
}
