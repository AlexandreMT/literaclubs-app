import { Result, TransactionContext } from '@literaclubs/shared';
import { CatalogErrors } from '../../../../catalog.errors';
import type { Edition, EditionRepository } from '../../../../edition';
import type { ExternalRef } from '../../../../record';
import type { Snapshottable } from './in-memory-transaction.manager';

/** Fails `create` with EDITION_ALREADY_EXISTS on a taken ISBN-13 or source ref, like the unique indexes do. */
export class InMemoryEditionRepository implements EditionRepository, Snapshottable {
  readonly items = new Map<string, Edition>();
  private pendingConcurrent: Edition | null = null;
  // Rows another transaction committed: a rollback of this one never takes them away.
  private readonly committedElsewhere = new Map<string, Edition>();

  /** Stores `edition` as if another request committed it right before the next `create`. */
  simulateConcurrentInsert(edition: Edition): void {
    this.pendingConcurrent = edition;
  }

  /** Stores `edition` as if another request committed it right now, whatever this one writes next. */
  commitElsewhere(edition: Edition): void {
    this.items.set(edition.id, edition);
    this.committedElsewhere.set(edition.id, edition);
  }

  async create(edition: Edition, _tx?: TransactionContext): Promise<Result<void>> {
    if (this.pendingConcurrent !== null) {
      this.items.set(this.pendingConcurrent.id, this.pendingConcurrent);
      this.committedElsewhere.set(this.pendingConcurrent.id, this.pendingConcurrent);
      this.pendingConcurrent = null;
    }
    const taken = [...this.items.values()].some(
      (other) => this.sameIsbn(other, edition) || this.sameSource(other, edition),
    );
    if (taken) return Result.fail(CatalogErrors.EDITION_ALREADY_EXISTS);
    this.items.set(edition.id, edition);
    return Result.ok();
  }

  async findById(id: string): Promise<Result<Edition | null>> {
    return Result.ok(this.items.get(id) ?? null);
  }

  async findByIsbn13(isbn13: string): Promise<Result<Edition | null>> {
    return Result.ok([...this.items.values()].find((edition) => edition.isbn13 === isbn13) ?? null);
  }

  async findBySource(ref: ExternalRef): Promise<Result<Edition | null>> {
    const found = [...this.items.values()].find(
      (edition) => edition.source.provider === ref.provider && edition.source.externalId === ref.externalId,
    );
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

  private sameIsbn(a: Edition, b: Edition): boolean {
    return a.isbn13 !== undefined && a.isbn13 === b.isbn13;
  }

  private sameSource(a: Edition, b: Edition): boolean {
    return (
      a.source.externalId !== undefined &&
      a.source.provider === b.source.provider &&
      a.source.externalId === b.source.externalId
    );
  }
}
