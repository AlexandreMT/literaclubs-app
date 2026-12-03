import type { Result, TransactionContext } from '@literaclubs/shared';
import type { ClubModeratorDefaults } from '../model';

export interface ClubModeratorDefaultRepository {
  load(tx?: TransactionContext): Promise<Result<ClubModeratorDefaults>>;
  save(
    defaults: ClubModeratorDefaults,
    actorId: string | null,
    now: Date,
    tx?: TransactionContext,
  ): Promise<Result<void>>;
}
