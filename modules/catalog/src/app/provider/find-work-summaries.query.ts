import { Result } from '@literaclubs/shared';
import { WorkSummaryDTO } from '../dto/work-summary.dto';

// Reads works for a list, across work, work_author, author and the default edition. Unknown ids are left out; the order follows `workIds`.
export interface FindWorkSummariesQuery {
  execute(workIds: string[]): Promise<Result<WorkSummaryDTO[]>>;
}
