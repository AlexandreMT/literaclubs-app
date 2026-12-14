import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';

export interface MembershipPeriodProps extends EntityProps {
  joinedAt: Date;
  leftAt: Date | null;
  exitReason: string | null;
}

/** One stretch of a person's time in a club: from joining to leaving (open while `leftAt` is `null`). */
export class MembershipPeriod extends Entity<MembershipPeriod, MembershipPeriodProps> {
  private constructor(props: MembershipPeriodProps) {
    super(props);
  }

  static create(props: MembershipPeriodProps): MembershipPeriod {
    const result = MembershipPeriod.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: MembershipPeriodProps): Result<MembershipPeriod> {
    const id = Id.tryCreate(props.id);
    if (id.isFailure) {
      return Result.fail(id.errors!);
    }
    if (!(props.joinedAt instanceof Date) || Number.isNaN(props.joinedAt.getTime())) {
      return Result.fail(ClubErrors.MEMBERSHIP_INVALID);
    }
    if (props.leftAt !== null) {
      if (!(props.leftAt instanceof Date) || Number.isNaN(props.leftAt.getTime())) {
        return Result.fail(ClubErrors.MEMBERSHIP_INVALID);
      }
      if (props.leftAt.getTime() < props.joinedAt.getTime()) {
        return Result.fail(ClubErrors.MEMBERSHIP_INVALID);
      }
    }
    return Result.ok(new MembershipPeriod({ ...props, id: id.instance.value }));
  }
}
