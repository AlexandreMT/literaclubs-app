import { Result } from '@literaclubs/shared';
import { Quote, type QuoteRepository } from '../../../../index';

export class InMemoryQuoteRepository implements QuoteRepository {
  readonly items = new Map<string, Quote>();
  failOnFind?: string;
  failOnSave?: string;
  saveCalls = 0;

  only(): Quote {
    if (this.items.size !== 1) {
      throw new Error(`Expected 1 quote, found ${this.items.size}`);
    }
    return [...this.items.values()][0]!;
  }

  async findById(id: string): Promise<Result<Quote | null>> {
    if (this.failOnFind) {
      return Result.fail(this.failOnFind);
    }
    return Result.ok(this.items.get(id) ?? null);
  }

  async save(quote: Quote): Promise<Result<void>> {
    this.saveCalls += 1;
    if (this.failOnSave) {
      return Result.fail(this.failOnSave);
    }
    this.items.set(quote.id, quote);
    return Result.ok();
  }
}
