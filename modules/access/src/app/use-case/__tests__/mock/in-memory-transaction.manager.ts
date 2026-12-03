import type { TransactionContext, TransactionManager } from '@literaclubs/shared';

export interface Snapshottable {
  // Returns the function that restores the state captured by this call.
  snapshot(): () => void;
}

export class InMemoryTransactionManager implements TransactionManager {
  constructor(private readonly stores: Snapshottable[]) {}

  async runInTransaction<T>(operation: (context: TransactionContext) => Promise<T>): Promise<T> {
    const restores = this.stores.map((store) => store.snapshot());
    try {
      return await operation({});
    } catch (error: unknown) {
      restores.forEach((restore) => restore());
      throw error;
    }
  }
}
