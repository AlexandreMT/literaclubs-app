import { Result, TransactionContext } from '@literaclubs/shared';
import type { ExternalRef } from '../../../../record';
import type { Work, WorkRepository } from '../../../../work';
import type { InMemoryAuthorRepository } from './in-memory-author.repository';
import type { Snapshottable } from './in-memory-transaction.manager';

export class InMemoryWorkRepository implements WorkRepository, Snapshottable {
  readonly items = new Map<string, Work>();

  constructor(private readonly authors: InMemoryAuthorRepository) {}

  async create(work: Work, _tx?: TransactionContext): Promise<Result<void>> {
    this.items.set(work.id, work);
    return Result.ok();
  }

  async update(work: Work, _tx?: TransactionContext): Promise<Result<void>> {
    this.items.set(work.id, work);
    return Result.ok();
  }

  async findById(id: string): Promise<Result<Work | null>> {
    return Result.ok(this.items.get(id) ?? null);
  }

  async findByExternalRef(ref: ExternalRef): Promise<Result<Work | null>> {
    const found = [...this.items.values()].find((work) =>
      work.externalRefs.some((item) => item.provider === ref.provider && item.externalId === ref.externalId),
    );
    return Result.ok(found ?? null);
  }

  async findByTitleAndFirstAuthor(
    normalizedTitle: string,
    normalizedFirstAuthor: string,
  ): Promise<Result<Work | null>> {
    const found = [...this.items.values()].find((work) => {
      const first = this.authors.items.get(work.authorIds[0] ?? '');
      return work.normalizedTitle === normalizedTitle && first?.normalizedName === normalizedFirstAuthor;
    });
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
