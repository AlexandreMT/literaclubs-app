import { Result } from '@literaclubs/shared';
import type { OwnedWorkDTO } from '../dto/owned-work.dto';

/** Checks which of the asked catalog works belong to a member's library. */
export interface FindOwnedWorksQuery {
  execute(accountId: string, workIds: string[]): Promise<Result<OwnedWorkDTO[]>>;
}
