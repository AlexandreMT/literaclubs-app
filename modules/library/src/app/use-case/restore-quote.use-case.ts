import { Result, UseCase } from '@literaclubs/shared';
import type { Quote, QuoteRepository } from '../../quote';
import { LibraryCommandInput } from './library-command-input.service';

export interface RestoreQuoteInput {
  accountId: string;
  quoteId: string;
}

/** Restores a soft-deleted owned quote idempotently (restoring a live quote changes nothing). */
export class RestoreQuote implements UseCase<RestoreQuoteInput, void> {
  constructor(
    private readonly quotes: QuoteRepository,
    private readonly clock: () => Date,
  ) {}

  async execute(input: RestoreQuoteInput): Promise<Result<void>> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.quoteId);
    if (ids.isFailure) {
      return Result.fail(ids.errors!);
    }

    const owned = await LibraryCommandInput.loadOwnedQuote(this.quotes, ids.instance.targetId, ids.instance.accountId, {
      includeDeleted: true,
    });
    if (owned.isFailure) {
      return Result.fail(owned.errors!);
    }

    if (!owned.instance.isDeleted) {
      return Result.ok();
    }

    const restored = this.applyRestore(owned.instance);
    if (restored.isFailure) {
      return Result.fail(restored.errors!);
    }

    return this.quotes.save(restored.instance);
  }

  private applyRestore(quote: Quote): Result<Quote> {
    return quote.restore(this.clock());
  }
}
