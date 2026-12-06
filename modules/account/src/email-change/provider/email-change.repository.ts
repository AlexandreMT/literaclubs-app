import { CreateRepository, Result, TransactionContext, UpdateRepository } from '@literaclubs/shared';
import { EmailChange } from '../model/email-change.entity';

export interface EmailChangeRepository extends CreateRepository<EmailChange>, UpdateRepository<EmailChange> {
  // Answers Result.ok(null) when no change has this hash.
  findByTokenHash(tokenHash: string): Promise<Result<EmailChange | null>>;
  // Sets expiresAt = now on the user's unconfirmed, unexpired changes.
  expirePendingByUserId(userId: string, now: Date, tx?: TransactionContext): Promise<Result<void>>;
}
