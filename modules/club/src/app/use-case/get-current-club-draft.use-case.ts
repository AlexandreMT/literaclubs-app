import { Result, UseCase } from '@literaclubs/shared';
import type { FindOpenClubDraftQuery } from '../../club';
import type { ClubViewDTO } from '../dto';
import type { ClubViewAssembler } from './club-view-assembler.service';

export type GetCurrentClubDraftInput = { userId: string; locale?: string };

/** The person's open draft, or `null` when they have none. */
export class GetCurrentClubDraft implements UseCase<GetCurrentClubDraftInput, ClubViewDTO | null> {
  constructor(
    private readonly drafts: FindOpenClubDraftQuery,
    private readonly views: ClubViewAssembler,
  ) {}

  async execute(input: GetCurrentClubDraftInput): Promise<Result<ClubViewDTO | null>> {
    const found = await this.drafts.execute(input.userId);
    if (found.isFailure) return Result.fail(found.errors!);
    if (found.instance === null) return Result.ok<ClubViewDTO | null>(null);
    return this.views.assemble(found.instance, input.locale);
  }
}
