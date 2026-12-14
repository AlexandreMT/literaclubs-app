import { Result, UseCase } from '@literaclubs/shared';
import type { ImageStoreProvider } from '@literaclubs/media';
import type { ClubRepository } from '../../club';
import type { RemoveClubCoverOutput } from '../dto';
import { ClubCommandInput } from './club-command-input.service';

export type RemoveClubCoverInput = { userId: string; clubId: string };

/** Clears the cover of the creator's draft and removes the stored image. */
export class RemoveClubCover implements UseCase<RemoveClubCoverInput, RemoveClubCoverOutput> {
  constructor(
    private readonly clubs: ClubRepository,
    private readonly images: ImageStoreProvider,
    private readonly clock: () => Date,
  ) {}

  async execute(input: RemoveClubCoverInput): Promise<Result<RemoveClubCoverOutput>> {
    const owned = await ClubCommandInput.loadOwnedDraft(this.clubs, input.clubId, input.userId);
    if (owned.isFailure) return Result.fail(owned.errors!);
    const club = owned.instance;
    const mediaId = club.props.coverMediaId;
    if (mediaId === null) return Result.ok({ orphanedMediaId: null });

    const cleared = club.changeCover(null, this.clock());
    if (cleared.isFailure) return Result.fail(cleared.errors!);
    const saved = await this.clubs.save(cleared.instance);
    if (saved.isFailure) return Result.fail(saved.errors!);

    const removed = await ClubCommandInput.removeImage(this.images, mediaId, input.userId);
    return Result.ok({ orphanedMediaId: removed ? null : mediaId });
  }
}
