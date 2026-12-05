import { Result, TransactionContext } from '@literaclubs/shared';
import { Password } from '../../../../password';
import type { PasswordRepository } from '../../../../password';
import type { Snapshottable } from './in-memory-user.repository';

export class InMemoryPasswordRepository implements PasswordRepository, Snapshottable {
  readonly items = new Map<string, Password>();
  failOnCreate?: string;

  async create(password: Password, _tx?: TransactionContext): Promise<Result<void>> {
    if (this.failOnCreate) return Result.fail(this.failOnCreate);
    this.items.set(password.id, password);
    return Result.ok();
  }

  async findCurrentByUserId(userId: string): Promise<Result<Password | null>> {
    const owned = [...this.items.values()].filter((password) => password.userId === userId);
    const current = owned.reduce<Password | null>(
      (latest, password) => (!latest || password.createdAt >= latest.createdAt ? password : latest),
      null,
    );
    return Result.ok(current);
  }

  snapshot(): () => void {
    const saved = new Map(this.items);
    return () => {
      this.items.clear();
      saved.forEach((value, key) => this.items.set(key, value));
    };
  }
}
