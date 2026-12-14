import { Result, type TransactionManager, UseCase } from '@literaclubs/shared';
import { Membership, type MembershipRepository } from '../../membership';
import type { ClubRepository } from '../../club';
import type { PublishClubOutput } from '../dto';
import { ClubCommandInput } from './club-command-input.service';

export type PublishClubInput = { userId: string; clubId: string };

/** Publishes the creator's complete draft and makes them its owner, in one transaction. */
export class PublishClub implements UseCase<PublishClubInput, PublishClubOutput> {
  constructor(
    private readonly clubs: ClubRepository,
    private readonly memberships: MembershipRepository,
    private readonly transactions: TransactionManager,
    private readonly clock: () => Date,
  ) {}

  async execute(input: PublishClubInput): Promise<Result<PublishClubOutput>> {
    const owned = await ClubCommandInput.loadOwnedDraft(this.clubs, input.clubId, input.userId);
    if (owned.isFailure) return Result.fail(owned.errors!);
    const club = owned.instance;

    const missingFields = club.missingRequiredFields();
    if (missingFields.length > 0) return Result.ok({ outcome: 'incomplete', missingFields });

    const now = this.clock();
    const published = club.publish(now);
    if (published.isFailure) return Result.fail(published.errors!);
    const ownership = Membership.startOwnership({ clubId: club.id, accountId: input.userId, now });
    if (ownership.isFailure) return Result.fail(ownership.errors!);

    const persisted = await this.persist(published.instance, ownership.instance);
    if (persisted.isFailure) return Result.fail(persisted.errors!);
    return Result.ok({ outcome: 'published', slug: published.instance.props.slug! });
  }

  // A failure inside throws so the transaction rolls back and the club stays a draft.
  private persist(club: Parameters<ClubRepository['save']>[0], ownership: Membership): Promise<Result<void>> {
    return Result.tryAsync(() =>
      this.transactions.runInTransaction(async (tx) => {
        (await this.clubs.save(club, tx)).validator.throwsIfFailed();
        (await this.memberships.create(ownership, tx)).validator.throwsIfFailed();
      }),
    );
  }
}
