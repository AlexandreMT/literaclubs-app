import type { Result, TransactionContext } from '@literaclubs/shared';
import type { Membership } from '../model';

/** Persistence of the membership aggregate (with its periods). */
export interface MembershipRepository {
  create(membership: Membership, tx?: TransactionContext): Promise<Result<void>>;
}
