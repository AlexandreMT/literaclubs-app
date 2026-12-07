import { Result, TransactionContext } from '@literaclubs/shared';
import type { Author, AuthorRepository } from '../../../../author';
import type { Snapshottable } from './in-memory-transaction.manager';

export class InMemoryAuthorRepository implements AuthorRepository, Snapshottable {
  readonly items = new Map<string, Author>();

  async create(author: Author, _tx?: TransactionContext): Promise<Result<void>> {
    this.items.set(author.id, author);
    return Result.ok();
  }

  async findByNormalizedNames(names: string[]): Promise<Result<Author[]>> {
    return Result.ok([...this.items.values()].filter((author) => names.includes(author.normalizedName)));
  }

  snapshot(): () => void {
    const saved = new Map(this.items);
    return () => {
      this.items.clear();
      saved.forEach((value, key) => this.items.set(key, value));
    };
  }
}
