import type { Result, TransactionContext } from '@literaclubs/shared';
import type { ClubReading } from '../model';

/** Persistence of the club reading aggregate (stages and materials inside it). Reads ignore removed readings. */
export interface ClubReadingRepository {
  /** Fails with `CLUB_READING_SLUG_TAKEN` on the live-slug unique index. */
  create(reading: ClubReading, tx?: TransactionContext): Promise<Result<void>>;
  /** Fails with `CLUB_READING_CONFLICT` when the stored `updated_at` is not `expectedUpdatedAt`. */
  save(reading: ClubReading, expectedUpdatedAt: Date, tx?: TransactionContext): Promise<Result<void>>;
  findById(id: string): Promise<Result<ClubReading | null>>;
  findLiveBySlug(clubId: string, slug: string): Promise<Result<ClubReading | null>>;
  /** The candidates already held by a live reading of the club. */
  findLiveSlugs(clubId: string, candidates: string[]): Promise<Result<string[]>>;
}
