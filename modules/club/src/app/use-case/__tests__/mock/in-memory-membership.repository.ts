import { Result } from '@literaclubs/shared';
import type { Membership, MembershipRepository } from '../../../../index';
import type { Snapshottable } from './in-memory-transaction.manager';

export class InMemoryMembershipRepository implements MembershipRepository, Snapshottable {
  readonly items = new Map<string, Membership>();
  failOnCreate?: string;

  /** Stores a membership as is. */
  seed(membership: Membership): Membership {
    this.items.set(membership.id, membership);
    return membership;
  }

  async create(membership: Membership): Promise<Result<void>> {
    if (this.failOnCreate) return Result.fail(this.failOnCreate);
    this.items.set(membership.id, membership);
    return Result.ok();
  }

  async findByClubAndAccount(clubId: string, accountId: string): Promise<Result<Membership | null>> {
    const found = [...this.items.values()].find(
      (membership) => membership.props.clubId === clubId && membership.props.accountId === accountId,
    );
    return Result.ok(found ?? null);
  }

  snapshot(): () => void {
    const saved = new Map(this.items);
    return () => {
      this.items.clear();
      saved.forEach((value, key) => this.items.set(key, value));
    };
  }
}
