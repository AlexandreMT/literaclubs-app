import { Result, UseCase } from '@literaclubs/shared';
import type { ImageStoreProvider } from '@literaclubs/media';
import type { ClubRepository } from '../../club';
import type { SetClubCoverOutput } from '../dto';
import { ClubCommandInput } from './club-command-input.service';

export type SetClubCoverInput = { userId: string; clubId: string; bytes: Uint8Array };

/** Stores a new cover for the creator's draft and replaces the previous one. */
export class SetClubCover implements UseCase<SetClubCoverInput, SetClubCoverOutput> {
  constructor(
    private readonly clubs: ClubRepository,
    private readonly images: ImageStoreProvider,
    private readonly clock: () => Date,
  ) {}

  async execute(input: SetClubCoverInput): Promise<Result<SetClubCoverOutput>> {
    const owned = await ClubCommandInput.loadOwnedDraft(this.clubs, input.clubId, input.userId);
    if (owned.isFailure) return Result.fail(owned.errors!);
    // The draft state is checked before the upload so a published club never reaches the store.
    const club = owned.instance;
    const probe = club.changeCover(club.props.coverMediaId, this.clock());
    if (probe.isFailure) return Result.fail(probe.errors!);

    const stored = await this.images.store({ ownerId: input.userId, purpose: 'club-cover', bytes: input.bytes });
    if (stored.isFailure) return Result.fail(stored.errors!);
    const image = stored.instance;

    const changed = club.changeCover(image.mediaId, this.clock());
    const saved = changed.isFailure ? changed : await this.clubs.save(changed.instance);
    if (saved.isFailure) {
      await ClubCommandInput.removeImage(this.images, image.mediaId, input.userId);
      return Result.fail(saved.errors!);
    }

    const previous = club.props.coverMediaId;
    const orphanedMediaId = await this.removePrevious(previous, input.userId);
    return Result.ok({ coverMediaId: image.mediaId, coverUrl: image.url, orphanedMediaId });
  }

  /** The previous cover id when its removal failed, else `null`. */
  private async removePrevious(previous: string | null, userId: string): Promise<string | null> {
    if (previous === null) return null;
    const removed = await ClubCommandInput.removeImage(this.images, previous, userId);
    return removed ? null : previous;
  }
}
