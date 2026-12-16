import type { Result } from '@literaclubs/shared';
import type { DocumentInfoDTO } from '../dto';

// Reads media_asset: type and size of each ready private asset in `mediaIds`; removed, public or unknown ids are left out.
export interface FindDocumentInfoQuery {
  execute(mediaIds: string[]): Promise<Result<DocumentInfoDTO[]>>;
}
