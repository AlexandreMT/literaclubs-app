import { Result, UseCase } from '@literaclubs/shared';
import type { ImageStoreProvider } from '@literaclubs/media';
import type { Club, ClubRepository } from '../../club';
import { ClubCommandInput } from './club-command-input.service';

export type DiscardClubDraftInput = { userId: string; clubId: string };

/** `orphanedMediaId` names a cover whose removal failed, left for a later cleanup. */
export type DiscardClubDraftOutput = { orphanedMediaId: string | null };

/** Discards the creator's draft and removes its cover; a failed removal never undoes the discard. */
export class DiscardClubDraft implements UseCase<DiscardClubDraftInput, DiscardClubDraftOutput> {
  constructor(
    private readonly clubs: ClubRepository,
    private readonly images: ImageStoreProvider,
    private readonly clock: () => Date,
  ) {}

  async execute(input: DiscardClubDraftInput): Promise<Result<DiscardClubDraftOutput>> {
    const owned = await ClubCommandInput.loadOwnedDraft(this.clubs, input.clubId, input.userId);
    if (owned.isFailure) return Result.fail(owned.errors!);
    const discarded = owned.instance.discard(this.clock());
    if (discarded.isFailure) return Result.fail(discarded.errors!);

    const saved = await this.clubs.save(discarded.instance);
    if (saved.isFailure) return Result.fail(saved.errors!);
    return Result.ok({ orphanedMediaId: await this.removeCover(discarded.instance, input.userId) });
  }

  /** The cover id when its removal failed, else `null`. */
  private async removeCover(club: Club, userId: string): Promise<string | null> {
    const mediaId = club.props.coverMediaId;
    if (mediaId === null) return null;
    const removed = await this.images.remove({ mediaId, ownerId: userId });
    return removed.isFailure ? mediaId : null;
  }
}
