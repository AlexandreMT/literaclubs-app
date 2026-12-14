import type { Result, TransactionContext } from '@literaclubs/shared';
import type { Club } from '../model';

/** Persistence of the club aggregate. Every read ignores rows with `deletedAt` set. */
export interface ClubRepository {
  /** Fails with `CLUB_DRAFT_EXISTS` or `CLUB_SLUG_TAKEN` on the matching unique index. */
  create(club: Club, tx?: TransactionContext): Promise<Result<void>>;
  /** Writes the club and its ordered genres; fails with `CLUB_SLUG_TAKEN` on the slug unique index. */
  save(club: Club, tx?: TransactionContext): Promise<Result<void>>;
  findById(id: string): Promise<Result<Club | null>>;
  findOpenDraftOf(creatorId: string): Promise<Result<Club | null>>;
  /** The clubs that already hold any of these slugs. */
  findSlugHolders(slugs: string[]): Promise<Result<{ slug: string; clubId: string }[]>>;
}
