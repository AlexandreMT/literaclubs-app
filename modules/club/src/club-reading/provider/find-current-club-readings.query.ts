import type { Result } from '@literaclubs/shared';
import type { ClubReadingRecordDTO } from '../../app/dto/club-reading-record.dto';

/** The club's live readings not yet concluded, without their materials (`materials: []`). */
export interface FindCurrentClubReadingsQuery {
  execute(clubId: string): Promise<Result<ClubReadingRecordDTO[]>>;
}
