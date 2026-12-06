import { Result, TransactionContext } from '@literaclubs/shared';
import { EmailChange } from '../../../../email-change';
import type { EmailChangeRepository } from '../../../../email-change';
import type { Snapshottable } from './in-memory-user.repository';

export class InMemoryEmailChangeRepository implements EmailChangeRepository, Snapshottable {
  readonly items = new Map<string, EmailChange>();
  failOnCreate?: string;
  failOnUpdate?: string;

  async create(change: EmailChange, _tx?: TransactionContext): Promise<Result<void>> {
    if (this.failOnCreate) return Result.fail(this.failOnCreate);
    this.items.set(change.id, change);
    return Result.ok();
  }

  async update(change: EmailChange, _tx?: TransactionContext): Promise<Result<void>> {
    if (this.failOnUpdate) return Result.fail(this.failOnUpdate);
    this.items.set(change.id, change);
    return Result.ok();
  }

  async findByTokenHash(tokenHash: string): Promise<Result<EmailChange | null>> {
    const found = [...this.items.values()].find((change) => change.tokenHash === tokenHash);
    return Result.ok(found ?? null);
  }

  async expirePendingByUserId(userId: string, now: Date, _tx?: TransactionContext): Promise<Result<void>> {
    for (const [id, change] of this.items) {
      if (change.userId !== userId || !change.isUsable(now)) continue;
      const expired = change.cloneWith({ expiresAt: now });
      if (expired.isFailure) return Result.fail(expired.errors!);
      this.items.set(id, expired.instance);
    }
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
