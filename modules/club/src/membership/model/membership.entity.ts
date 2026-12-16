import {
  CLUB_ROLES,
  ClubPermission,
  ClubRole,
  clubPermissionsOf,
  Entity,
  EntityProps,
  Id,
  Result,
} from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import { MembershipPeriod, MembershipPeriodProps } from './membership-period.entity';
import { MembershipStatus } from './membership-status.enum';

export interface MembershipProps extends EntityProps {
  clubId: string;
  accountId: string;
  role: ClubRole;
  status: MembershipStatus;
  /** Grants held on top of the role; only a moderator carries any. */
  permissions: ClubPermission[];
  periods: MembershipPeriodProps[];
}

/** A person's membership in a club, with the periods they have been in it. */
export class Membership extends Entity<Membership, MembershipProps> {
  private constructor(props: MembershipProps) {
    super(props);
  }

  static create(props: MembershipProps): Membership {
    const result = Membership.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: MembershipProps): Result<Membership> {
    const id = Id.tryCreate(props.id);
    const clubId = Id.tryCreate(props.clubId);
    const accountId = Id.tryCreate(props.accountId);
    const identity = Result.combine([id, clubId, accountId]);
    if (identity.isFailure) {
      return Result.fail(identity.errors!);
    }

    if (!CLUB_ROLES.includes(props.role)) {
      return Result.fail(ClubErrors.MEMBERSHIP_INVALID);
    }
    if (!Object.values(MembershipStatus).includes(props.status)) {
      return Result.fail(ClubErrors.MEMBERSHIP_INVALID);
    }
    if (!Array.isArray(props.permissions) || (props.role !== 'moderator' && props.permissions.length > 0)) {
      return Result.fail(ClubErrors.MEMBERSHIP_INVALID);
    }
    if (!Array.isArray(props.periods) || props.periods.length === 0) {
      return Result.fail(ClubErrors.MEMBERSHIP_INVALID);
    }
    const periods = props.periods.map((period) => MembershipPeriod.tryCreate(period));
    const periodsResult = Result.combine(periods);
    if (periodsResult.isFailure) {
      return Result.fail(periodsResult.errors!);
    }

    return Result.ok(
      new Membership({
        ...props,
        id: id.instance.value,
        clubId: clubId.instance.value,
        accountId: accountId.instance.value,
        permissions: [...props.permissions],
        periods: periods.map((period) => ({ ...period.instance.props })),
      }),
    );
  }

  /** The creator's membership of a club they just published: owner, active, one open period. */
  static startOwnership(input: { clubId: string; accountId: string; now: Date }): Result<Membership> {
    return Membership.tryCreate({
      id: Id.createUUID(),
      clubId: input.clubId,
      accountId: input.accountId,
      role: 'owner',
      status: MembershipStatus.Active,
      permissions: [],
      periods: [{ id: Id.createUUID(), joinedAt: input.now, leftAt: null, exitReason: null }],
      createdAt: input.now,
      updatedAt: input.now,
    });
  }

  /** Only an active membership counts as being in the club; requested, suspended, removed or left do not. */
  get isActive(): boolean {
    return this.props.status === MembershipStatus.Active;
  }

  /** What this membership can do: the role's permissions plus, for a moderator, the grants held. */
  effectivePermissions(): ClubPermission[] {
    return clubPermissionsOf(this.props.role, this.props.permissions);
  }
}
