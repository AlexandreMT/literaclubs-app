import { InMemoryAuthorRepository } from './in-memory-author.repository';
import { InMemoryEditionRepository } from './in-memory-edition.repository';
import { InMemoryTransactionManager } from './in-memory-transaction.manager';
import { InMemoryWorkRepository } from './in-memory-work.repository';

export const ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';

/** The in-memory catalog the import use cases run against. */
export function createCatalogFixture() {
  const authors = new InMemoryAuthorRepository();
  const works = new InMemoryWorkRepository(authors);
  const editions = new InMemoryEditionRepository();
  const transactions = new InMemoryTransactionManager([authors, works, editions]);
  return { authors, works, editions, transactions };
}
