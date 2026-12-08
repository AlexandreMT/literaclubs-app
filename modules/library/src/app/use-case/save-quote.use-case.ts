import { type DomainEventPublisher, Id, Result, UseCase } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import { type LibraryItem, type LibraryItemRepository, type Reading, Visibility } from '../../library-item';
import { Quote, type QuoteRepository, QuoteText } from '../../quote';
import { validateQuotePage } from '../../quote/model/quote.entity';
import { LibraryCommandInput } from './library-command-input.service';
import { LibraryEvents } from './library-events.service';

export interface SaveQuoteInput {
  accountId: string;
  bookId: string;
  readingId?: string;
  text: string;
  page: number;
  visibility: Visibility;
}

export interface SaveQuoteOutput {
  quoteId: string;
}

interface ValidatedQuoteInput {
  accountId: string;
  bookId: string;
  readingId?: string;
  text: string;
  page: number;
  visibility: Visibility;
}

/** Saves a book quote (optionally linked to a reading) and publishes `library.public_quote_saved` when public. */
export class SaveQuote implements UseCase<SaveQuoteInput, SaveQuoteOutput> {
  constructor(
    private readonly items: LibraryItemRepository,
    private readonly quotes: QuoteRepository,
    private readonly events: DomainEventPublisher,
    private readonly clock: () => Date,
  ) {}

  async execute(input: SaveQuoteInput): Promise<Result<SaveQuoteOutput>> {
    const validated = this.validateInput(input);
    if (validated.isFailure) {
      return Result.fail(validated.errors!);
    }

    const owned = await LibraryCommandInput.loadOwnedBook(
      this.items,
      validated.instance.bookId,
      validated.instance.accountId,
    );
    if (owned.isFailure) {
      return Result.fail(owned.errors!);
    }

    const pageCheck = this.validateReadingPageLimit(owned.instance, validated.instance);
    if (pageCheck.isFailure) {
      return Result.fail(pageCheck.errors!);
    }

    const now = this.clock();
    const quote = this.buildQuote(owned.instance.id, validated.instance, now);
    if (quote.isFailure) {
      return Result.fail(quote.errors!);
    }

    const saved = await this.quotes.save(quote.instance);
    if (saved.isFailure) {
      return Result.fail(saved.errors!);
    }

    await this.publishPublicQuote(owned.instance.workId, quote.instance, now);
    return Result.ok({ quoteId: quote.instance.id });
  }

  private validateInput(input: SaveQuoteInput): Result<ValidatedQuoteInput> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.bookId);
    const readingId = LibraryCommandInput.optionalId(input.readingId);
    const text = QuoteText.tryCreate(input.text);
    const page = validateQuotePage(input.page);
    const visibility = LibraryCommandInput.parseEnum(Visibility, input.visibility, LibraryErrors.VISIBILITY_INVALID);

    const combined = Result.combine([ids, readingId, text, page, visibility]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok({
      accountId: ids.instance.accountId,
      bookId: ids.instance.targetId,
      readingId: readingId.instance ?? undefined,
      text: text.instance.value,
      page: page.instance,
      visibility: visibility.instance,
    });
  }

  private validateReadingPageLimit(book: LibraryItem, input: ValidatedQuoteInput): Result<void> {
    if (input.readingId === undefined) {
      return Result.ok();
    }
    const reading: Reading | undefined = book.readingById(input.readingId);
    if (reading === undefined) {
      return Result.fail(LibraryErrors.READING_NOT_FOUND);
    }
    return LibraryCommandInput.ensurePageWithinReadingTotal(reading, input.page);
  }

  private buildQuote(bookId: string, input: ValidatedQuoteInput, now: Date): Result<Quote> {
    return Quote.tryCreate({
      id: Id.createUUID(),
      accountId: input.accountId,
      libraryItemId: bookId,
      readingId: input.readingId,
      text: input.text,
      page: input.page,
      visibility: input.visibility,
      createdAt: now,
      updatedAt: now,
    });
  }

  private async publishPublicQuote(workId: string, quote: Quote, now: Date): Promise<void> {
    const event = LibraryEvents.publicQuoteSavedEvent(
      { accountId: quote.accountId, workId, quoteId: quote.id, visibility: quote.visibility },
      now,
    );
    if (event !== null) {
      await LibraryEvents.publishBestEffort(this.events, [event]);
    }
  }
}
