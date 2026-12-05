import { Result, TransactionContext } from '@literaclubs/shared';
import { Profile } from '../../../../profile';
import type { ProfileRepository } from '../../../../profile';
import type { Snapshottable } from './in-memory-user.repository';

export class InMemoryProfileRepository implements ProfileRepository, Snapshottable {
  readonly items = new Map<string, Profile>();
  failOnCreate?: string;
  failOnUpdate?: string;

  async create(profile: Profile, _tx?: TransactionContext): Promise<Result<void>> {
    if (this.failOnCreate) return Result.fail(this.failOnCreate);
    this.items.set(profile.id, profile);
    return Result.ok();
  }

  async update(profile: Profile, _tx?: TransactionContext): Promise<Result<void>> {
    if (this.failOnUpdate) return Result.fail(this.failOnUpdate);
    this.items.set(profile.id, profile);
    return Result.ok();
  }

  // Like the Prisma adapter: a missing record is Result.ok(null), not a failure.
  async findById(id: string): Promise<Result<Profile | null>> {
    return Result.ok(this.items.get(id) ?? null);
  }

  snapshot(): () => void {
    const saved = new Map(this.items);
    return () => {
      this.items.clear();
      saved.forEach((value, key) => this.items.set(key, value));
    };
  }
}
