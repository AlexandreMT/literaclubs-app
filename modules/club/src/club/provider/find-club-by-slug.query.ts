import type { Result } from '@literaclubs/shared';
import type { ClubRecordDTO } from '../../app/dto/club-record.dto';

export interface FindClubBySlugQuery {
  execute(slug: string): Promise<Result<ClubRecordDTO | null>>;
}
