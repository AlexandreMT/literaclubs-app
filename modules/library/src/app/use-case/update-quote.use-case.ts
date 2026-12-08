import { type DomainEventPublisher, Result, UseCase } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import { type LibraryItem, type LibraryItemRepository, Visibility } from '../../library-item';
import { Quote, type QuoteRepository, QuoteText } from '../../quote';
import { validateQuotePage } from '../../quote/model/quote.entity';
import { LibraryCommandInput } from './library-command-input.service';
import { LibraryEvents } from './library-events.service';

export interface UpdateQuoteInput {
  accountId: string;
  quoteId: string;
  text?: string;
  page?: number;
  visibility?: Visibility;
}

interface ValidatedUpdateQuoteInput {
  accountId: string;
  quoteId: string;
  text?: string;
  page?: number;
  visibility?: Visibility;
}

/** Updates a live owned quote and publishes `library.public_quote_saved` when it becomes or stays public with new text. */
export class UpdateQuote implements UseCase<UpdateQuoteInput, void> {
  constructor(
    private readonly quotes: QuoteRepository,
    private readonly items: LibraryItemRepository,
    private readonly events: DomainEventPublisher,
    private readonly clock: () => Date,
  ) {}

  async execute(input: UpdateQuoteInput): Promise<Result<void>> {
    const validated = this.validateInput(input);
    if (validated.isFailure) {
      return Result.fail(validated.errors!);
    }

    const ownedQuote = await LibraryCommandInput.loadOwnedQuote(
      this.quotes,
      validated.instance.quoteId,
      validated.instance.accountId,
    );
    if (ownedQuote.isFailure) {
      return Result.fail(ownedQuote.errors!);
    }

    const ownedBook = await LibraryCommandInput.loadOwnedBook(
      this.items,
      ownedQuote.instance.libraryItemId,
      validated.instance.accountId,
    );
    if (ownedBook.isFailure) {
      return Result.fail(ownedBook.errors!);
    }

    const now = this.clock();
    const updated = this.applyEdit(ownedQuote.instance, ownedBook.instance, validated.instance, now);
    if (updated.isFailure) {
      return Result.fail(updated.errors!);
    }

    const saved = await this.quotes.save(updated.instance);
    if (saved.isFailure) {
      return Result.fail(saved.errors!);
    }

    await this.publishIfPublicChange(ownedBook.instance.workId, ownedQuote.instance, updated.instance, now);
    return Result.ok();
  }

  private validateInput(input: UpdateQuoteInput): Result<ValidatedUpdateQuoteInput> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.quoteId);
    const text = this.parseOptionalText(input.text);
    const page = this.parseOptionalPage(input.page);
    const visibility = this.parseOptionalVisibility(input.visibility);

    const combined = Result.combine([ids, text, page, visibility]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok({
      accountId: ids.instance.accountId,
      quoteId: ids.instance.targetId,
      text: text.instance ?? undefined,
      page: page.instance ?? undefined,
      visibility: visibility.instance ?? undefined,
    });
  }

  private parseOptionalText(raw: string | undefined): Result<string | null> {
    if (raw === undefined) {
      return Result.ok<string | null>(null);
    }
    const parsed = QuoteText.tryCreate(raw);
    return parsed.isFailure ? parsed.withFail : Result.ok<string | null>(parsed.instance.value);
  }

  private parseOptionalPage(raw: number | undefined): Result<number | null> {
    if (raw === undefined) {
      return Result.ok<number | null>(null);
    }
    const parsed = validateQuotePage(raw);
    return parsed.isFailure ? parsed.withFail : Result.ok<number | null>(parsed.instance);
  }

  private parseOptionalVisibility(raw: Visibility | undefined): Result<Visibility | null> {
    if (raw === undefined) {
      return Result.ok<Visibility | null>(null);
    }
    const parsed = LibraryCommandInput.parseEnum(Visibility, raw, LibraryErrors.VISIBILITY_INVALID);
    return parsed.isFailure ? parsed.withFail : Result.ok<Visibility | null>(parsed.instance);
  }

  private applyEdit(quote: Quote, book: LibraryItem, patch: ValidatedUpdateQuoteInput, now: Date): Result<Quote> {
    const edited = quote.edit({ text: patch.text, page: patch.page, visibility: patch.visibility }, now);
    if (edited.isFailure) {
      return edited.withFail;
    }

    const linkedReading = quote.readingId !== undefined ? book.readingById(quote.readingId) : undefined;
    const pageCheck = LibraryCommandInput.ensurePageWithinReadingTotal(linkedReading, edited.instance.page);
    if (pageCheck.isFailure) {
      return pageCheck.withFail;
    }

    return edited;
  }

  private async publishIfPublicChange(workId: string, previous: Quote, updated: Quote, now: Date): Promise<void> {
    if (updated.visibility !== Visibility.PUBLIC) {
      return;
    }
    if (previous.visibility === Visibility.PUBLIC && updated.text === previous.text) {
      return;
    }

    const event = LibraryEvents.publicQuoteSavedEvent(
      { accountId: updated.accountId, workId, quoteId: updated.id, visibility: updated.visibility },
      now,
    );
    if (event !== null) {
      await LibraryEvents.publishBestEffort(this.events, [event]);
    }
  }
}
