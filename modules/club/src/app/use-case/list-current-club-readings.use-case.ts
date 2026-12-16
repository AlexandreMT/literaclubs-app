import { Result, type UseCase } from '@literaclubs/shared';
import type { FindCurrentClubReadingsQuery } from '../../club-reading';
import type { CurrentClubReadingsDTO } from '../dto';
import type { ClubReadingAccess } from './club-reading-access.service';
import type { ClubReadingViewAssembler } from './club-reading-view-assembler.service';

export type ListCurrentClubReadingsInput = { clubSlug: string; viewerId: string | null };

/** The club's readings not yet concluded, soonest discussion first, and whether the viewer may manage them. */
export class ListCurrentClubReadings implements UseCase<ListCurrentClubReadingsInput, CurrentClubReadingsDTO> {
  constructor(
    private readonly access: ClubReadingAccess,
    private readonly readings: FindCurrentClubReadingsQuery,
    private readonly views: ClubReadingViewAssembler,
    private readonly clock: () => Date,
  ) {}

  async execute(input: ListCurrentClubReadingsInput): Promise<Result<CurrentClubReadingsDTO>> {
    const viewer = await this.access.forViewing(input.clubSlug, input.viewerId);
    if (viewer.isFailure) return Result.fail(viewer.errors!);
    const records = await this.readings.execute(viewer.instance.clubId);
    if (records.isFailure) return Result.fail(records.errors!);

    const summaries = await this.views.summaries(records.instance, viewer.instance.timeZone, this.clock());
    if (summaries.isFailure) return Result.fail(summaries.errors!);
    return Result.ok({ canManage: viewer.instance.canManage, readings: summaries.instance });
  }
}
