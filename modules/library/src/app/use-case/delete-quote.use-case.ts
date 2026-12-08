import { Result, UseCase } from '@literaclubs/shared';
import type { Quote, QuoteRepository } from '../../quote';
import { LibraryCommandInput } from './library-command-input.service';

export interface DeleteQuoteInput {
  accountId: string;
  quoteId: string;
}

/** Soft-deletes an owned quote idempotently (deleting an already deleted quote changes nothing). */
export class DeleteQuote implements UseCase<DeleteQuoteInput, void> {
  constructor(
    private readonly quotes: QuoteRepository,
    private readonly clock: () => Date,
  ) {}

  async execute(input: DeleteQuoteInput): Promise<Result<void>> {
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

    if (owned.instance.isDeleted) {
      return Result.ok();
    }

    const deleted = this.applyDelete(owned.instance);
    if (deleted.isFailure) {
      return Result.fail(deleted.errors!);
    }

    return this.quotes.save(deleted.instance);
  }

  private applyDelete(quote: Quote): Result<Quote> {
    return quote.softDelete(this.clock());
  }
}
