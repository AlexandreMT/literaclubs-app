import { Id, Result, TimeZone, type ClubPermission } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import { ClubSlug, ClubStatus, ClubVisibility, type FindClubBySlugQuery } from '../../club';
import type { Membership, MembershipRepository } from '../../membership';
import type { ClubReadingViewer, ClubRecordDTO } from '../dto';

const MANAGE_READINGS = 'club.readings.manage' satisfies ClubPermission;

/** Who may see and who may manage a club's readings, from the club's visibility and the person's membership. */
export class ClubReadingAccess {
  constructor(
    private readonly clubs: FindClubBySlugQuery,
    private readonly memberships: MembershipRepository,
  ) {}

  /** A private club hides its readings from anyone but active members (`CLUB_READING_NOT_FOUND`, never forbidden). */
  async forViewing(clubSlug: string, viewerId: string | null): Promise<Result<ClubReadingViewer>> {
    const club = await this.loadPublishedClub(clubSlug);
    if (club.isFailure) return Result.fail(club.errors!);
    const membership = await this.loadMembership(club.instance.id, viewerId);
    if (membership.isFailure) return Result.fail(membership.errors!);

    const viewer = this.toViewer(club.instance, membership.instance);
    const hidden = club.instance.visibility === ClubVisibility.PRIVATE && !viewer.isActiveMember;
    return hidden ? Result.fail(ClubErrors.CLUB_READING_NOT_FOUND) : Result.ok(viewer);
  }

  async forManaging(clubSlug: string, userId: string): Promise<Result<ClubReadingViewer>> {
    const viewer = await this.forViewing(clubSlug, userId);
    if (viewer.isFailure) return Result.fail(viewer.errors!);
    return viewer.instance.canManage ? viewer : Result.fail(ClubErrors.CLUB_READING_FORBIDDEN);
  }

  private async loadPublishedClub(clubSlug: string): Promise<Result<ClubRecordDTO>> {
    if (ClubSlug.tryCreate(clubSlug).isFailure) return Result.fail(ClubErrors.CLUB_NOT_FOUND);
    const found = await this.clubs.execute(clubSlug);
    if (found.isFailure) return Result.fail(found.errors!);
    const club = found.instance;
    return club === null || club.status !== ClubStatus.PUBLISHED
      ? Result.fail(ClubErrors.CLUB_NOT_FOUND)
      : Result.ok(club);
  }

  // An anonymous viewer, or an id that cannot be an account, has no membership.
  private async loadMembership(clubId: string, viewerId: string | null): Promise<Result<Membership | null>> {
    if (viewerId === null || Id.tryCreate(viewerId).isFailure) return Result.ok(null);
    return this.memberships.findByClubAndAccount(clubId, viewerId);
  }

  private toViewer(club: ClubRecordDTO, membership: Membership | null): ClubReadingViewer {
    const isActiveMember = membership?.isActive ?? false;
    return {
      clubId: club.id,
      clubSlug: club.slug!,
      timeZone: TimeZone.resolveOrDefault(club.timeZone).value,
      meetingCadence: club.meetingCadence,
      isActiveMember,
      canManage: isActiveMember && membership!.effectivePermissions().includes(MANAGE_READINGS),
    };
  }
}
