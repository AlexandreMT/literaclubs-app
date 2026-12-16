import type { Result } from '@literaclubs/shared';
import type { ClubReadingRecordDTO } from '../../app/dto/club-reading-record.dto';

/** A live (not removed) reading of the club by its slug, concluded or not. */
export interface FindClubReadingQuery {
  execute(clubId: string, readingSlug: string): Promise<Result<ClubReadingRecordDTO | null>>;
}
