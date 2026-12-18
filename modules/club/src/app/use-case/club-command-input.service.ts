import { Id, Result } from '@literaclubs/shared';
import type { ImageStoreProvider } from '@literaclubs/media';
import { ClubErrors } from '../../club.errors';
import { CLUB_STEP_ORDER, type Club, type ClubRepository, type ClubStep } from '../../club';
import type { ClubRecordDTO } from '../dto';

/** Ownership, input parsing and record mapping shared by the club command use cases. */
export class ClubCommandInput {
  /** The creator's live club; an unknown id, a discarded club or another person's club all answer `CLUB_NOT_FOUND`. */
  static async loadOwnedDraft(clubs: ClubRepository, clubId: string, userId: string): Promise<Result<Club>> {
    if (Id.tryCreate(clubId).isFailure) return Result.fail(ClubErrors.CLUB_NOT_FOUND);
    const found = await clubs.findById(clubId);
    if (found.isFailure) return Result.fail(found.errors!);

    const club = found.instance;
    if (club === null || club.deletedAt !== null || !club.isCreatedBy(userId)) {
      return Result.fail(ClubErrors.CLUB_NOT_FOUND);
    }
    return Result.ok(club);
  }

  /** Removes an image; a failed or rejected removal answers `false` so it can be reported as orphaned. */
  static async removeImage(images: ImageStoreProvider, mediaId: string, ownerId: string): Promise<boolean> {
    try {
      return (await images.remove({ mediaId, ownerId })).isOk;
    } catch {
      return false;
    }
  }

  static parseStep(raw: string): Result<ClubStep> {
    const step = CLUB_STEP_ORDER.find((candidate) => candidate === raw);
    return step === undefined ? Result.fail(ClubErrors.CLUB_STEP_INVALID) : Result.ok(step);
  }

  static toRecord(club: Club): ClubRecordDTO {
    const props = club.props;
    return {
      id: club.id,
      slug: props.slug,
      slugCustomized: props.slugCustomized,
      name: props.name,
      description: props.description,
      coverMediaId: props.coverMediaId,
      introVideoUrl: props.introVideoUrl,
      clubType: props.clubType,
      genreIds: [...props.genreIds],
      primaryLanguage: props.primaryLanguage,
      countryCode: props.countryCode,
      city: props.city,
      audience: props.audience,
      ageRange: props.ageRange,
      format: props.format,
      meetingCadence: props.meetingCadence,
      timeZone: props.timeZone,
      visibility: props.visibility,
      joinPolicy: props.joinPolicy,
      memberLimit: props.memberLimit,
      rules: props.rules,
      accessModel: props.accessModel,
      memberCount: props.memberCount,
      status: props.status,
      furthestStep: props.furthestStep,
      creatorId: props.creatorId,
      publishedAt: props.publishedAt?.toISOString() ?? null,
      createdAt: club.createdAt.toISOString(),
      updatedAt: club.updatedAt.toISOString(),
    };
  }
}
