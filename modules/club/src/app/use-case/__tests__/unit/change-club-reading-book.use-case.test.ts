import { ChangeClubReadingBook, ClubErrors, ClubReadingAccess, type ClubReading } from '../../../../index';
import {
  aMembership,
  anEdition,
  aPublishedClub,
  aReading,
  CLUB_SLUG,
  OTHER_EDITION_ID,
  OTHER_WORK_ID,
  OWNER_ID,
  READING_NOW,
} from '../mock/club-reading.fixture';
import { FakeWorkEditionsQuery } from '../mock/fake-work-editions.query';
import { InMemoryClubReadingRepository } from '../mock/in-memory-club-reading.repository';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';
import { InMemoryMembershipRepository } from '../mock/in-memory-membership.repository';

const READING_SLUG = 'memorias-postumas-de-bras-cubas';

describe('ChangeClubReadingBook', () => {
  let readings: InMemoryClubReadingRepository;
  let editions: FakeWorkEditionsQuery;
  let reading: ClubReading;
  let now: Date;
  let useCase: ChangeClubReadingBook;

  beforeEach(() => {
    const clubs = new InMemoryClubRepository();
    const memberships = new InMemoryMembershipRepository();
    readings = new InMemoryClubReadingRepository();
    editions = new FakeWorkEditionsQuery();
    const club = clubs.seed(aPublishedClub());
    memberships.seed(aMembership(club, OWNER_ID, 'owner'));
    reading = readings.seed(aReading(club, { stages: 2 }));
    editions.setWork(OTHER_WORK_ID, [
      anEdition({ editionId: OTHER_EDITION_ID, workId: OTHER_WORK_ID, pageCount: 300 }),
    ]);
    now = READING_NOW;
    useCase = new ChangeClubReadingBook(
      new ClubReadingAccess(clubs.findBySlug, memberships),
      readings,
      editions,
      () => now,
    );
  });

  function version(): string {
    return readings.get(reading.id).updatedAt.toISOString();
  }

  test('swaps the book of a scheduled reading and keeps its slug', async () => {
    const result = await useCase.execute({
      userId: OWNER_ID,
      clubSlug: CLUB_SLUG,
      readingSlug: READING_SLUG,
      workId: OTHER_WORK_ID,
      expectedUpdatedAt: version(),
    });

    expect(result.errors).toBeUndefined();
    expect(result.instance).toEqual({ outcome: 'changed' });
    expect(readings.get(reading.id).props).toMatchObject({
      workId: OTHER_WORK_ID,
      editionId: OTHER_EDITION_ID,
      totalPages: 300,
      slug: READING_SLUG,
    });
  });

  test('a book too short for the stages is rejected', async () => {
    editions.setWork(OTHER_WORK_ID, [
      anEdition({ editionId: OTHER_EDITION_ID, workId: OTHER_WORK_ID, pageCount: 200 }),
    ]);
    const result = await useCase.execute({
      userId: OWNER_ID,
      clubSlug: CLUB_SLUG,
      readingSlug: READING_SLUG,
      workId: OTHER_WORK_ID,
      expectedUpdatedAt: version(),
    });
    expect(result.instance).toEqual({
      outcome: 'rejected',
      violation: { code: ClubErrors.CLUB_READING_PAGE_BEYOND_END, details: { stage: 2, totalPages: 200 } },
    });
    expect(readings.get(reading.id).props.workId).toBe(reading.props.workId);
  });

  test('a reading already started fails CLUB_READING_NOT_SCHEDULED', async () => {
    now = new Date('2026-11-22T12:00:00.000Z');
    const result = await useCase.execute({
      userId: OWNER_ID,
      clubSlug: CLUB_SLUG,
      readingSlug: READING_SLUG,
      workId: OTHER_WORK_ID,
      expectedUpdatedAt: version(),
    });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_NOT_SCHEDULED]);
  });

  test('an unknown work fails CLUB_READING_BOOK_NOT_FOUND', async () => {
    const result = await useCase.execute({
      userId: OWNER_ID,
      clubSlug: CLUB_SLUG,
      readingSlug: READING_SLUG,
      workId: '13131313-1313-4131-8131-131313131313',
      expectedUpdatedAt: version(),
    });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_BOOK_NOT_FOUND]);
  });

  test('a stale expectedUpdatedAt fails CLUB_READING_CONFLICT and keeps the book', async () => {
    const stale = version();
    readings.touch(reading.id, new Date('2026-11-01T11:59:00.000Z'));
    const result = await useCase.execute({
      userId: OWNER_ID,
      clubSlug: CLUB_SLUG,
      readingSlug: READING_SLUG,
      workId: OTHER_WORK_ID,
      expectedUpdatedAt: stale,
    });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_CONFLICT]);
    expect(readings.get(reading.id).props.workId).toBe(reading.props.workId);
  });
});
