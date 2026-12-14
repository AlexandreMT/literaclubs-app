import { Result } from '@literaclubs/shared';
import type { Membership, MembershipRepository } from '../../../../index';
import type { Snapshottable } from './in-memory-transaction.manager';

export class InMemoryMembershipRepository implements MembershipRepository, Snapshottable {
  readonly items = new Map<string, Membership>();
  failOnCreate?: string;

  async create(membership: Membership): Promise<Result<void>> {
    if (this.failOnCreate) return Result.fail(this.failOnCreate);
    this.items.set(membership.id, membership);
    return Result.ok();
  }

  snapshot(): () => void {
    const saved = new Map(this.items);
    return () => {
      this.items.clear();
      saved.forEach((value, key) => this.items.set(key, value));
    };
  }
}
