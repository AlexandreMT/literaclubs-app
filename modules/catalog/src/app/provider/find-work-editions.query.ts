import { Result } from '@literaclubs/shared';
import { EditionSummaryDTO } from '../dto/edition-summary.dto';

// Reads the editions of a work: the default edition first, then by creation. Answers ok(null) when the work does not exist.
export interface FindWorkEditionsQuery {
  execute(workId: string): Promise<Result<EditionSummaryDTO[] | null>>;
}
