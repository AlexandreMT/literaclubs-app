import {
  LIBRARY_PUBLIC_RATING_SET_EVENT,
  LibraryErrors,
  LibraryItem,
  RateReading,
  ReadingStatus,
  Visibility,
} from '../../../../index';
import { aBook, aReading } from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const READING_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MISSING_READING_ID = '88888888-8888-4888-8888-888888888888';
const NOW = new Date('2026-12-08T12:00:00.000Z');

describe('RateReading', () => {
  let items: InMemoryLibraryItemRepository;
  let events: FakeEventPublisher;
  let useCase: RateReading;

  beforeEach(() => {
    items = new InMemoryLibraryItemRepository();
    events = new FakeEventPublisher();
    useCase = new RateReading(items, events, () => NOW);
  });

  test('a public rating publishes library.public_rating_set; a private one does not', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [aReading({ id: READING_1, status: ReadingStatus.FINISHED })],
      }),
    );
    await items.create(book);

    const priv = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      rating: 4,
      visibility: Visibility.PRIVATE,
    });
    expect(priv.isOk).toBe(true);
    expect(items.only().readingById(READING_1)!.rating).toBe(4);
    expect(items.only().readingById(READING_1)!.ratingVisibility).toBe(Visibility.PRIVATE);
    expect(events.published).toEqual([]);

    const pub = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      rating: 5,
      visibility: Visibility.PUBLIC,
    });
    expect(pub.isOk).toBe(true);
    expect(items.only().readingById(READING_1)!.rating).toBe(5);
    expect(items.only().readingById(READING_1)!.ratingVisibility).toBe(Visibility.PUBLIC);
    expect(events.published).toEqual([
      {
        name: LIBRARY_PUBLIC_RATING_SET_EVENT,
        occurredAt: NOW,
        payload: {
          accountId: OWNER_ID,
          workId: book.workId,
          readingId: READING_1,
          rating: 5,
        },
      },
    ]);
  });

  test('rating null clears the rating and does not publish library.public_rating_set', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [aReading({ id: READING_1, rating: 5, ratingVisibility: Visibility.PUBLIC })],
      }),
    );
    await items.create(book);

    const cleared = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      rating: null,
      visibility: Visibility.PUBLIC,
    });

    expect(cleared.isOk).toBe(true);
    expect(items.only().readingById(READING_1)!.rating).toBeUndefined();
    expect(items.only().readingById(READING_1)!.ratingVisibility).toBe(Visibility.PUBLIC);
    expect(events.published).toEqual([]);
  });

  test('rejects invalid rating, visibility, ids, and missing or unowned reading', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [aReading({ id: READING_1, rating: 3, ratingVisibility: Visibility.PRIVATE })],
      }),
    );
    await items.create(book);

    for (const badRating of [0, 6, 3.5, undefined as unknown as number]) {
      expect(
        (
          await useCase.execute({
            accountId: OWNER_ID,
            readingId: READING_1,
            rating: badRating,
            visibility: Visibility.PRIVATE,
          })
        ).errors,
      ).toEqual([LibraryErrors.RATING_INVALID]);
    }

    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          readingId: READING_1,
          rating: 4,
          visibility: 'friends' as Visibility,
        })
      ).errors,
    ).toEqual([LibraryErrors.VISIBILITY_INVALID]);

    expect(
      (
        await useCase.execute({
          accountId: OTHER_ACCOUNT_ID,
          readingId: READING_1,
          rating: 5,
          visibility: Visibility.PUBLIC,
        })
      ).errors,
    ).toEqual([LibraryErrors.READING_NOT_FOUND]);

    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          readingId: MISSING_READING_ID,
          rating: 5,
          visibility: Visibility.PUBLIC,
        })
      ).errors,
    ).toEqual([LibraryErrors.READING_NOT_FOUND]);

    expect(
      (
        await useCase.execute({
          accountId: 'bad',
          readingId: READING_1,
          rating: 5,
          visibility: Visibility.PRIVATE,
        })
      ).errors,
    ).toEqual(['INVALID_ID']);

    expect(items.only().readingById(READING_1)!.rating).toBe(3);
  });

  test('save failure stops before publishing; event publisher failure does not fail command', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, readings: [aReading({ id: READING_1 })] }));
    await items.create(book);

    items.failOnSave = 'DB_ERROR';
    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          readingId: READING_1,
          rating: 5,
          visibility: Visibility.PUBLIC,
        })
      ).errors,
    ).toEqual(['DB_ERROR']);
    expect(events.published).toEqual([]);

    items.failOnSave = undefined;
    events.shouldThrow = true;
    const ok = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      rating: 5,
      visibility: Visibility.PUBLIC,
    });
    expect(ok.isOk).toBe(true);
    expect(items.only().readingById(READING_1)!.rating).toBe(5);
  });
});
