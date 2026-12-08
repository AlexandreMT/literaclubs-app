import { type DomainEventPublisher, Result, UseCase } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import { type LibraryItem, type LibraryItemRepository, Rating, type Reading, Visibility } from '../../library-item';
import { LibraryCommandInput } from './library-command-input.service';
import { LibraryEvents } from './library-events.service';

export interface RateReadingInput {
  accountId: string;
  readingId: string;
  rating: number | null;
  visibility: Visibility;
}

interface ValidatedRateInput {
  accountId: string;
  readingId: string;
  rating: number | null;
  visibility: Visibility;
}

/** Sets or clears a reading's rating and visibility, publishing `library.public_rating_set` when public. */
export class RateReading implements UseCase<RateReadingInput, void> {
  constructor(
    private readonly items: LibraryItemRepository,
    private readonly events: DomainEventPublisher,
    private readonly clock: () => Date,
  ) {}

  async execute(input: RateReadingInput): Promise<Result<void>> {
    const validated = this.validateInput(input);
    if (validated.isFailure) {
      return Result.fail(validated.errors!);
    }

    const owned = await LibraryCommandInput.loadOwnedByReadingId(
      this.items,
      validated.instance.readingId,
      validated.instance.accountId,
    );
    if (owned.isFailure) {
      return Result.fail(owned.errors!);
    }

    const now = this.clock();
    const rated = this.applyRate(owned.instance, validated.instance, now);
    if (rated.isFailure) {
      return Result.fail(rated.errors!);
    }

    const saved = await this.items.save(rated.instance);
    if (saved.isFailure) {
      return Result.fail(saved.errors!);
    }

    await this.publishPublicRating(rated.instance, rated.instance.readingById(validated.instance.readingId)!, now);
    return Result.ok();
  }

  private validateInput(input: RateReadingInput): Result<ValidatedRateInput> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.readingId);
    const rating = this.parseRating(input.rating);
    const visibility = LibraryCommandInput.parseEnum(Visibility, input.visibility, LibraryErrors.VISIBILITY_INVALID);
    const combined = Result.combine([ids, rating, visibility]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok({
      accountId: ids.instance.accountId,
      readingId: ids.instance.targetId,
      rating: rating.instance,
      visibility: visibility.instance,
    });
  }

  private parseRating(raw: number | null): Result<number | null> {
    if (raw === null) {
      return Result.ok<number | null>(null);
    }
    const parsed = Rating.tryCreate(raw);
    return parsed.isFailure ? parsed.withFail : Result.ok<number | null>(parsed.instance.value);
  }

  private applyRate(book: LibraryItem, input: ValidatedRateInput, now: Date): Result<LibraryItem> {
    return book.rate(input.readingId, input.rating, input.visibility, now);
  }

  private async publishPublicRating(book: LibraryItem, reading: Reading, now: Date): Promise<void> {
    const event = LibraryEvents.publicRatingSetEvent(book, reading, now);
    if (event !== null) {
      await LibraryEvents.publishBestEffort(this.events, [event]);
    }
  }
}
