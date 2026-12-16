import type { Result, TransactionContext } from '@literaclubs/shared';
import type { Membership } from '../model';

/** Persistence of the membership aggregate (with its periods). */
export interface MembershipRepository {
  create(membership: Membership, tx?: TransactionContext): Promise<Result<void>>;
  /** The person's membership of the club in any status, or `null` when they never had one. */
  findByClubAndAccount(clubId: string, accountId: string): Promise<Result<Membership | null>>;
}
