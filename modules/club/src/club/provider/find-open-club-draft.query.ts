import type { Result } from '@literaclubs/shared';
import type { ClubRecordDTO } from '../../app/dto/club-record.dto';

export interface FindOpenClubDraftQuery {
  execute(creatorId: string): Promise<Result<ClubRecordDTO | null>>;
}
