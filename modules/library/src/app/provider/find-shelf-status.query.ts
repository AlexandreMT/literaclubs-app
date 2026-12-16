import { Result } from '@literaclubs/shared';
import type { ShelfStatusDTO } from '../dto/shelf-status.dto';

/** Reads a member's shelf status of one catalog work; `null` when the work is not in the member's library. */
export interface FindShelfStatusQuery {
  execute(accountId: string, workId: string): Promise<Result<ShelfStatusDTO | null>>;
}
