import { Result, type UseCase } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import type { FindClubReadingQuery } from '../../club-reading';
import type { ClubReadingRecordDTO, ClubReadingViewDTO } from '../dto';
import type { ClubReadingAccess } from './club-reading-access.service';
import type { ClubReadingViewAssembler } from './club-reading-view-assembler.service';

export type GetClubReadingInput = { clubSlug: string; readingSlug: string; viewerId: string | null };

/** A reading's page as the viewer may see it; a private club's reading exists only for its members. */
export class GetClubReading implements UseCase<GetClubReadingInput, ClubReadingViewDTO> {
  constructor(
    private readonly access: ClubReadingAccess,
    private readonly readings: FindClubReadingQuery,
    private readonly views: ClubReadingViewAssembler,
    private readonly clock: () => Date,
  ) {}

  async execute(input: GetClubReadingInput): Promise<Result<ClubReadingViewDTO>> {
    const viewer = await this.access.forViewing(input.clubSlug, input.viewerId);
    if (viewer.isFailure) return Result.fail(viewer.errors!);
    const record = await this.load(viewer.instance.clubId, input.readingSlug);
    if (record.isFailure) return Result.fail(record.errors!);
    return this.views.view(record.instance, viewer.instance, this.clock());
  }

  private async load(clubId: string, readingSlug: string): Promise<Result<ClubReadingRecordDTO>> {
    const found = await this.readings.execute(clubId, readingSlug);
    if (found.isFailure) return Result.fail(found.errors!);
    return found.instance === null ? Result.fail(ClubErrors.CLUB_READING_NOT_FOUND) : Result.ok(found.instance);
  }
}
