import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import {
  LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
  LIBRARY_PUBLIC_RATING_SET_EVENT,
  LIBRARY_READING_FINISHED_EVENT,
  LibraryEvents,
  LibraryItem,
  Reading,
  ReadingStatus,
  Visibility,
} from '../../../../index';
import {
  DEFAULT_ACCOUNT_ID,
  DEFAULT_CLUB_READING_ID,
  DEFAULT_WORK_ID,
  aBook,
  aReading,
} from '../../../../library-item/model/__tests__/mock/library-item.mock';

const NOW = new Date('2026-12-07T12:00:00.000Z');
const READING_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const READING_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const QUOTE_1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

describe('LibraryEvents', () => {
  test('readingFinishedEvents emits only readings that became finished, including clubReadingId and finishedOn', () => {
    const previouslyFinished = aReading({ id: READING_1, status: ReadingStatus.FINISHED, finishedOn: '2025-01-10' });
    const previouslyOpen = aReading({ id: READING_2, status: ReadingStatus.READING, startedOn: '2026-11-01' });
    const previous = LibraryItem.create(aBook({ readings: [previouslyFinished, previouslyOpen] }));

    const nowFinished = Reading.create({
      ...previouslyOpen.props,
      status: ReadingStatus.FINISHED,
      finishedOn: '2026-12-07',
      clubId: '44444444-4444-4444-8444-444444444444',
      clubReadingId: DEFAULT_CLUB_READING_ID,
    });
    const current = LibraryItem.create(aBook({ id: previous.id, readings: [previouslyFinished, nowFinished] }));

    const events = LibraryEvents.readingFinishedEvents(current, previous, NOW);

    expect(events).toEqual([
      {
        name: LIBRARY_READING_FINISHED_EVENT,
        occurredAt: NOW,
        payload: {
          accountId: DEFAULT_ACCOUNT_ID,
          workId: DEFAULT_WORK_ID,
          readingId: READING_2,
          clubReadingId: DEFAULT_CLUB_READING_ID,
          finishedOn: '2026-12-07',
        },
      },
    ]);
  });

  test('publicRatingSetEvent emits only for non-null public ratings', () => {
    const publicReading = aReading({ id: READING_1, rating: 5, ratingVisibility: Visibility.PUBLIC });
    const privateReading = aReading({ id: READING_2, rating: 4, ratingVisibility: Visibility.PRIVATE });
    const unratedPublic = aReading({ rating: undefined, ratingVisibility: Visibility.PUBLIC });
    const book = LibraryItem.create(aBook({ readings: [publicReading] }));

    expect(LibraryEvents.publicRatingSetEvent(book, publicReading, NOW)).toEqual({
      name: LIBRARY_PUBLIC_RATING_SET_EVENT,
      occurredAt: NOW,
      payload: {
        accountId: DEFAULT_ACCOUNT_ID,
        workId: DEFAULT_WORK_ID,
        readingId: READING_1,
        rating: 5,
      },
    });
    expect(LibraryEvents.publicRatingSetEvent(book, privateReading, NOW)).toBeNull();
    expect(LibraryEvents.publicRatingSetEvent(book, unratedPublic, NOW)).toBeNull();
  });

  test('publicQuoteSavedEvent emits only for public quotes', () => {
    expect(
      LibraryEvents.publicQuoteSavedEvent(
        {
          accountId: DEFAULT_ACCOUNT_ID,
          workId: DEFAULT_WORK_ID,
          quoteId: QUOTE_1,
          visibility: Visibility.PUBLIC,
        },
        NOW,
      ),
    ).toEqual({
      name: LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
      occurredAt: NOW,
      payload: {
        accountId: DEFAULT_ACCOUNT_ID,
        workId: DEFAULT_WORK_ID,
        quoteId: QUOTE_1,
      },
    });

    expect(
      LibraryEvents.publicQuoteSavedEvent(
        {
          accountId: DEFAULT_ACCOUNT_ID,
          workId: DEFAULT_WORK_ID,
          quoteId: QUOTE_1,
          visibility: Visibility.PRIVATE,
        },
        NOW,
      ),
    ).toBeNull();
  });

  test('publishBestEffort publishes non-empty batches, skips empty batches, and swallows errors', async () => {
    const publisher = new FakeEventPublisher();
    const event = LibraryEvents.publicQuoteSavedEvent(
      {
        accountId: DEFAULT_ACCOUNT_ID,
        workId: DEFAULT_WORK_ID,
        quoteId: QUOTE_1,
        visibility: Visibility.PUBLIC,
      },
      NOW,
    )!;

    await LibraryEvents.publishBestEffort(publisher, []);
    expect(publisher.published).toEqual([]);

    await LibraryEvents.publishBestEffort(publisher, [event]);
    expect(publisher.published).toEqual([event]);

    publisher.shouldThrow = true;
    await expect(LibraryEvents.publishBestEffort(publisher, [event])).resolves.toBeUndefined();
  });
});
