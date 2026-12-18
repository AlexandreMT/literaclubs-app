import { Result, UseCase } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import { Club, ClubSlug, type ClubRepository } from '../../club';
import type { ClubDraftSaveDTO } from '../dto';
import { ClubCommandInput } from './club-command-input.service';
import type { ClubSlugClaim, ClubSlugResolver } from './club-slug-resolver.service';
import type { ClubViewAssembler } from './club-view-assembler.service';

export type StartClubDraftInput = { userId: string; name: string; locale?: string };

/** Starts the person's only open draft from its name, taking the address the name gives when it is free. */
export class StartClubDraft implements UseCase<StartClubDraftInput, ClubDraftSaveDTO> {
  constructor(
    private readonly clubs: ClubRepository,
    private readonly slugs: ClubSlugResolver,
    private readonly views: ClubViewAssembler,
    private readonly clock: () => Date,
  ) {}

  async execute(input: StartClubDraftInput): Promise<Result<ClubDraftSaveDTO>> {
    const none = await this.ensureNoOpenDraft(input.userId);
    if (none.isFailure) return Result.fail(none.errors!);
    const draft = this.startDraft(input);
    if (draft.isFailure) return Result.fail(draft.errors!);
    const claimed = await this.claimSlugFromName(draft.instance);
    if (claimed.isFailure) return Result.fail(claimed.errors!);

    const created = await this.clubs.create(claimed.instance.club);
    if (created.isFailure) return Result.fail(created.errors!);
    return this.toOutput(claimed.instance, input.locale);
  }

  private async ensureNoOpenDraft(userId: string): Promise<Result<void>> {
    const found = await this.clubs.findOpenDraftOf(userId);
    if (found.isFailure) return Result.fail(found.errors!);
    return found.instance === null ? Result.ok() : Result.fail(ClubErrors.CLUB_DRAFT_EXISTS);
  }

  private startDraft(input: StartClubDraftInput): Result<Club> {
    return Club.startDraft({ creatorId: input.userId, name: input.name, slug: null, now: this.clock() });
  }

  private claimSlugFromName(draft: Club): Promise<Result<ClubSlugClaim>> {
    return this.slugs.claim(draft, ClubSlug.fromName(draft.props.name), false, this.clock());
  }

  private async toOutput(claim: ClubSlugClaim, locale?: string): Promise<Result<ClubDraftSaveDTO>> {
    const view = await this.views.assemble(ClubCommandInput.toRecord(claim.club), locale);
    if (view.isFailure) return Result.fail(view.errors!);
    return Result.ok({ draft: view.instance, slugConflict: claim.slugConflict });
  }
}
