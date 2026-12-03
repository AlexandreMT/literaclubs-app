import { Result, type TransactionContext } from '@literaclubs/shared';
import type { AccessChange, AccessChangeRepository } from '../../../../access-change';
import type { Snapshottable } from './in-memory-transaction.manager';

export class InMemoryAccessChangeRepository implements AccessChangeRepository, Snapshottable {
  items: AccessChange[] = [];
  private failNext = false;

  async append(change: AccessChange, _tx?: TransactionContext): Promise<Result<void>> {
    if (this.failNext) {
      this.failNext = false;
      return Result.fail('APPEND_FAILED');
    }
    this.items.push(change);
    return Result.ok();
  }

  /** Test helper: the next append fails, as a database error after the other writes would. */
  failNextAppend(): void {
    this.failNext = true;
  }

  snapshot(): () => void {
    const saved = [...this.items];
    return () => {
      this.items = saved;
    };
  }
}
