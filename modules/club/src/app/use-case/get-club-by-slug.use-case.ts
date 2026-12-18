import { Result, UseCase } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import { ClubSlug, ClubStatus, type FindClubBySlugQuery } from '../../club';
import type { ClubRecordDTO, ClubViewDTO } from '../dto';
import type { ClubViewAssembler } from './club-view-assembler.service';

export type GetClubBySlugInput = { slug: string; viewerId: string | null; locale?: string };

/** A club by its address; a draft exists only for its creator. */
export class GetClubBySlug implements UseCase<GetClubBySlugInput, ClubViewDTO> {
  constructor(
    private readonly clubs: FindClubBySlugQuery,
    private readonly views: ClubViewAssembler,
  ) {}

  async execute(input: GetClubBySlugInput): Promise<Result<ClubViewDTO>> {
    const found = await this.findVisible(input);
    if (found.isFailure) return Result.fail(found.errors!);
    return this.views.assemble(found.instance, input.locale);
  }

  private async findVisible(input: GetClubBySlugInput): Promise<Result<ClubRecordDTO>> {
    if (ClubSlug.tryCreate(input.slug).isFailure) return Result.fail(ClubErrors.CLUB_NOT_FOUND);
    const found = await this.clubs.execute(input.slug);
    if (found.isFailure) return Result.fail(found.errors!);

    const club = found.instance;
    const hidden = club === null || (club.status === ClubStatus.DRAFT && club.creatorId !== input.viewerId);
    return hidden ? Result.fail(ClubErrors.CLUB_NOT_FOUND) : Result.ok(club);
  }
}
