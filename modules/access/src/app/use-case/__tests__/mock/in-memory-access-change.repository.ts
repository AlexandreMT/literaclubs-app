import { Result, type TransactionContext } from '@literaclubs/shared';
import type { AccessChange, AccessChangeRepository } from '../../../../access-change';
import type { Snapshottable } from './in-memory-transaction.manager';

export class InMemoryAccessChangeRepository implements AccessChangeRepository, Snapshottable {
  items: AccessChange[] = [];

  async append(change: AccessChange, _tx?: TransactionContext): Promise<Result<void>> {
    this.items.push(change);
    return Result.ok();
  }

  snapshot(): () => void {
    const saved = [...this.items];
    return () => {
      this.items = saved;
    };
  }
}
