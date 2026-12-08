import type { DomainEvent, DomainEventPublisher } from '@literaclubs/shared';
import { LibraryItem, Reading, ReadingStatus, Visibility } from '../../library-item';
import {
  LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
  LIBRARY_PUBLIC_RATING_SET_EVENT,
  LIBRARY_READING_FINISHED_EVENT,
  type LibraryPublicQuoteSavedEvent,
  type LibraryPublicRatingSetEvent,
  type LibraryReadingFinishedEvent,
} from '../event';

export interface PublicQuoteEventSource {
  accountId: string;
  workId: string;
  quoteId: string;
  visibility: Visibility;
}

/** Domain event builders and best-effort publishing helper for library commands. */
export class LibraryEvents {
  static async publishBestEffort(publisher: DomainEventPublisher, events: readonly DomainEvent[]): Promise<void> {
    if (events.length === 0) {
      return;
    }
    try {
      await publisher.publishAll(events);
    } catch {
      // Publishing is best-effort after persistence and must never fail the command.
    }
  }

  static readingFinishedEvents(
    item: LibraryItem,
    previous: LibraryItem | null,
    occurredAt: Date,
  ): LibraryReadingFinishedEvent[] {
    return item.orderedReadings
      .filter((reading) => {
        if (reading.status !== ReadingStatus.FINISHED) {
          return false;
        }
        const prior = previous?.readingById(reading.id);
        return prior === undefined || prior.status !== ReadingStatus.FINISHED;
      })
      .map((reading) => ({
        name: LIBRARY_READING_FINISHED_EVENT,
        occurredAt,
        payload: {
          accountId: item.accountId,
          workId: item.workId,
          readingId: reading.id,
          ...(reading.clubReadingId !== undefined ? { clubReadingId: reading.clubReadingId } : {}),
          ...(reading.finishedOn !== undefined ? { finishedOn: reading.finishedOn } : {}),
        },
      }));
  }

  static publicRatingSetEvent(
    item: LibraryItem,
    reading: Reading,
    occurredAt: Date,
  ): LibraryPublicRatingSetEvent | null {
    if (reading.rating === undefined || reading.ratingVisibility !== Visibility.PUBLIC) {
      return null;
    }

    return {
      name: LIBRARY_PUBLIC_RATING_SET_EVENT,
      occurredAt,
      payload: {
        accountId: item.accountId,
        workId: item.workId,
        readingId: reading.id,
        rating: reading.rating,
      },
    };
  }

  static publicQuoteSavedEvent(quote: PublicQuoteEventSource, occurredAt: Date): LibraryPublicQuoteSavedEvent | null {
    if (quote.visibility !== Visibility.PUBLIC) {
      return null;
    }

    return {
      name: LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
      occurredAt,
      payload: {
        accountId: quote.accountId,
        workId: quote.workId,
        quoteId: quote.quoteId,
      },
    };
  }
}
