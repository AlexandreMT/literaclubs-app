import { Result, TransactionContext } from '@literaclubs/shared';
import { CatalogErrors } from '../../../../catalog.errors';
import type { ExternalRef } from '../../../../record';
import type { Work, WorkRepository } from '../../../../work';
import type { InMemoryAuthorRepository } from './in-memory-author.repository';
import type { Snapshottable } from './in-memory-transaction.manager';

export class InMemoryWorkRepository implements WorkRepository, Snapshottable {
  readonly items = new Map<string, Work>();

  constructor(private readonly authors: InMemoryAuthorRepository) {}

  private pendingConcurrent: Work | null = null;
  // Rows another transaction committed: a rollback of this one never takes them away.
  private readonly committedElsewhere = new Map<string, Work>();

  /** Stores `work` as if another request committed it right before the next `create`. */
  simulateConcurrentWorkInsert(work: Work): void {
    this.pendingConcurrent = work;
  }

  /** Fails with WORK_ALREADY_EXISTS on a taken external ref, like the unique index does. */
  async create(work: Work, _tx?: TransactionContext): Promise<Result<void>> {
    if (this.pendingConcurrent !== null) {
      this.items.set(this.pendingConcurrent.id, this.pendingConcurrent);
      this.committedElsewhere.set(this.pendingConcurrent.id, this.pendingConcurrent);
      this.pendingConcurrent = null;
    }
    const taken = [...this.items.values()].some((other) =>
      other.externalRefs.some((ref) =>
        work.externalRefs.some((mine) => mine.provider === ref.provider && mine.externalId === ref.externalId),
      ),
    );
    if (taken) return Result.fail(CatalogErrors.WORK_ALREADY_EXISTS);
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
      this.committedElsewhere.forEach((value, key) => this.items.set(key, value));
    };
  }
}
