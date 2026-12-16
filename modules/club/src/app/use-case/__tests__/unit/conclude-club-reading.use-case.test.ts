import {
  CLUB_READING_CONCLUDED_EVENT,
  ClubErrors,
  ClubReadingAccess,
  ConcludeClubReading,
  type ClubReading,
} from '../../../../index';
import {
  aMembership,
  aPublishedClub,
  aReading,
  CLUB_SLUG,
  MEMBER_ID,
  OWNER_ID,
  READING_NOW,
} from '../mock/club-reading.fixture';
import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import { InMemoryClubReadingRepository } from '../mock/in-memory-club-reading.repository';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';
import { InMemoryMembershipRepository } from '../mock/in-memory-membership.repository';

const READING_SLUG = 'memorias-postumas-de-bras-cubas';

describe('ConcludeClubReading', () => {
  let readings: InMemoryClubReadingRepository;
  let events: FakeEventPublisher;
  let reading: ClubReading;
  let useCase: ConcludeClubReading;

  beforeEach(() => {
    const clubs = new InMemoryClubRepository();
    const memberships = new InMemoryMembershipRepository();
    readings = new InMemoryClubReadingRepository();
    events = new FakeEventPublisher();
    const club = clubs.seed(aPublishedClub());
    memberships.seed(aMembership(club, OWNER_ID, 'owner'));
    memberships.seed(aMembership(club, MEMBER_ID, 'member'));
    reading = readings.seed(aReading(club));
    useCase = new ConcludeClubReading(
      new ClubReadingAccess(clubs.findBySlug, memberships),
      readings,
      events,
      () => READING_NOW,
    );
  });

  test('records the conclusion and publishes it', async () => {
    const result = await useCase.execute({ userId: OWNER_ID, clubSlug: CLUB_SLUG, readingSlug: READING_SLUG });

    expect(result.errors).toBeUndefined();
    expect(readings.get(reading.id).concludedAt).toEqual(READING_NOW);
    expect(events.published).toEqual([
      {
        name: CLUB_READING_CONCLUDED_EVENT,
        occurredAt: READING_NOW,
        payload: { clubId: reading.clubId, clubReadingId: reading.id },
      },
    ]);
  });

  test('a concluded reading fails CLUB_READING_CONCLUDED', async () => {
    readings.seed(reading.conclude(READING_NOW).instance);
    const result = await useCase.execute({ userId: OWNER_ID, clubSlug: CLUB_SLUG, readingSlug: READING_SLUG });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_CONCLUDED]);
    expect(events.published).toEqual([]);
  });

  test('a plain member fails CLUB_READING_FORBIDDEN', async () => {
    const result = await useCase.execute({ userId: MEMBER_ID, clubSlug: CLUB_SLUG, readingSlug: READING_SLUG });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_FORBIDDEN]);
  });
});
