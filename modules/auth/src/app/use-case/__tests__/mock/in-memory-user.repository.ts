import { Result, TransactionContext } from '@literaclubs/shared';
import { User } from '../../../../user';
import type { UserRepository } from '../../../../user';

export interface Snapshottable {
  // Returns the function that restores the state captured by this call.
  snapshot(): () => void;
}

export class InMemoryUserRepository implements UserRepository, Snapshottable {
  readonly items = new Map<string, User>();
  failOnCreate?: string;
  failOnUpdate?: string;

  async create(user: User, _tx?: TransactionContext): Promise<Result<void>> {
    if (this.failOnCreate) return Result.fail(this.failOnCreate);
    this.items.set(user.id, user);
    return Result.ok();
  }

  async update(user: User, _tx?: TransactionContext): Promise<Result<void>> {
    if (this.failOnUpdate) return Result.fail(this.failOnUpdate);
    this.items.set(user.id, user);
    return Result.ok();
  }

  async findByEmail(email: string): Promise<Result<User | null>> {
    const found = [...this.items.values()].find((user) => user.email === email);
    return Result.ok(found ?? null);
  }

  async findById(id: string): Promise<Result<User | null>> {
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
