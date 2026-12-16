import {
  CLUB_READING_PUBLISHED_EVENT,
  ClubErrors,
  ClubReadingAccess,
  StartClubReading,
  type StartClubReadingInput,
} from '../../../../index';
import {
  aMembership,
  anEdition,
  aPublishedClub,
  aReading,
  CLUB_SLUG,
  EDITION_ID,
  MEMBER_ID,
  OTHER_EDITION_ID,
  OTHER_WORK_ID,
  OWNER_ID,
  READING_NOW,
  stageFields,
  WORK_ID,
  WORK_TITLE,
} from '../mock/club-reading.fixture';
import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import { FakeWorkEditionsQuery } from '../mock/fake-work-editions.query';
import { FakeWorkSummariesQuery } from '../mock/fake-work-summaries.query';
import { InMemoryClubReadingRepository } from '../mock/in-memory-club-reading.repository';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';
import { InMemoryMembershipRepository } from '../mock/in-memory-membership.repository';

describe('StartClubReading', () => {
  let clubs: InMemoryClubRepository;
  let memberships: InMemoryMembershipRepository;
  let readings: InMemoryClubReadingRepository;
  let editions: FakeWorkEditionsQuery;
  let works: FakeWorkSummariesQuery;
  let events: FakeEventPublisher;
  let useCase: StartClubReading;
  let clubId: string;

  function input(overrides: Partial<StartClubReadingInput> = {}): StartClubReadingInput {
    return {
      userId: OWNER_ID,
      clubSlug: CLUB_SLUG,
      workId: WORK_ID,
      editionId: EDITION_ID,
      startsOn: '2026-11-22',
      firstStage: stageFields(),
      ...overrides,
    };
  }

  function stored() {
    return [...readings.items.values()];
  }

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    memberships = new InMemoryMembershipRepository();
    readings = new InMemoryClubReadingRepository();
    editions = new FakeWorkEditionsQuery();
    works = new FakeWorkSummariesQuery();
    events = new FakeEventPublisher();
    const club = clubs.seed(aPublishedClub());
    clubId = club.id;
    memberships.seed(aMembership(club, OWNER_ID, 'owner'));
    memberships.seed(aMembership(club, MEMBER_ID, 'member'));
    editions.setWork(WORK_ID, [anEdition({ pageCount: 368 })]);
    editions.setWork(OTHER_WORK_ID, [anEdition({ editionId: OTHER_EDITION_ID, workId: OTHER_WORK_ID })]);
    works.add({
      workId: WORK_ID,
      title: WORK_TITLE,
      authors: ['Machado de Assis'],
      unreviewed: false,
      defaultEdition: { editionId: EDITION_ID, pageCount: 368 },
    });
    useCase = new StartClubReading(
      new ClubReadingAccess(clubs.findBySlug, memberships),
      readings,
      editions,
      works,
      events,
      () => READING_NOW,
    );
  });

  test('starts the reading under the title slug with the chosen edition page count and publishes it', async () => {
    const result = await useCase.execute(input());

    expect(result.errors).toBeUndefined();
    expect(result.instance).toEqual({ outcome: 'started', slug: 'memorias-postumas-de-bras-cubas' });
    const [reading] = stored();
    expect(reading?.props).toMatchObject({
      clubId,
      workId: WORK_ID,
      editionId: EDITION_ID,
      totalPages: 368,
      startsOn: '2026-11-22',
      createdBy: OWNER_ID,
    });
    expect(reading?.stages[0]?.discussionAt).toEqual(new Date('2026-12-20T22:30:00.000Z'));
    expect(events.published).toEqual([
      {
        name: CLUB_READING_PUBLISHED_EVENT,
        occurredAt: READING_NOW,
        payload: { clubId, clubReadingId: reading?.id, workId: WORK_ID },
      },
    ]);
  });

  test('without an edition id it takes the default edition', async () => {
    editions.setWork(WORK_ID, [
      anEdition({ editionId: OTHER_EDITION_ID, isDefault: false, pageCount: 500 }),
      anEdition({ pageCount: 368 }),
    ]);
    const result = await useCase.execute(input({ editionId: null }));
    expect(result.errors).toBeUndefined();
    expect(stored()[0]?.props).toMatchObject({ editionId: EDITION_ID, totalPages: 368 });
  });

  test('a second reading of the same book gets the next slug', async () => {
    readings.seed(aReading(aPublishedClub()));
    const result = await useCase.execute(input());
    expect(result.instance).toEqual({ outcome: 'started', slug: 'memorias-postumas-de-bras-cubas-2' });
  });

  test('an edition of another work fails CLUB_READING_BOOK_NOT_FOUND', async () => {
    const result = await useCase.execute(input({ editionId: OTHER_EDITION_ID }));
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_BOOK_NOT_FOUND]);
    expect(stored()).toHaveLength(0);
  });

  test('an unknown work fails CLUB_READING_BOOK_NOT_FOUND', async () => {
    const result = await useCase.execute(input({ workId: '13131313-1313-4131-8131-131313131313', editionId: null }));
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_BOOK_NOT_FOUND]);
  });

  test('an edition without a page count leaves totalPages null', async () => {
    editions.setWork(WORK_ID, [anEdition()]);
    const result = await useCase.execute(input());
    expect(result.errors).toBeUndefined();
    expect(stored()[0]?.totalPages).toBeNull();
  });

  test('an impossible start date fails CLUB_READING_STARTS_ON_INVALID', async () => {
    const result = await useCase.execute(input({ startsOn: '2026-02-30' }));
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_STARTS_ON_INVALID]);
    expect(stored()).toHaveLength(0);
  });

  test('an impossible discussion time fails CLUB_READING_DISCUSSION_INVALID', async () => {
    const result = await useCase.execute(input({ firstStage: stageFields({ discussionTime: '25:00' }) }));
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_DISCUSSION_INVALID]);
    expect(stored()).toHaveLength(0);
  });

  test('a schedule violation is rejected and nothing is created or published', async () => {
    const result = await useCase.execute(input({ firstStage: stageFields({ pageTo: 400 }) }));
    expect(result.errors).toBeUndefined();
    expect(result.instance).toEqual({
      outcome: 'rejected',
      violation: { code: ClubErrors.CLUB_READING_PAGE_BEYOND_END, details: { stage: 1, totalPages: 368 } },
    });
    expect(stored()).toHaveLength(0);
    expect(events.published).toEqual([]);
  });

  test('a plain member fails CLUB_READING_FORBIDDEN', async () => {
    const result = await useCase.execute(input({ userId: MEMBER_ID }));
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_FORBIDDEN]);
    expect(stored()).toHaveLength(0);
  });

  test('a slug taken between the check and the insert is retried with the next candidate', async () => {
    readings.beforeNextCreate = () => readings.seed(aReading(aPublishedClub()));

    const result = await useCase.execute(input());

    expect(result.instance).toEqual({ outcome: 'started', slug: 'memorias-postumas-de-bras-cubas-2' });
    expect(readings.createdSlugs).toEqual(['memorias-postumas-de-bras-cubas', 'memorias-postumas-de-bras-cubas-2']);
    expect(stored()).toHaveLength(2);
  });

  test('a failing event publisher does not fail the command', async () => {
    events.shouldThrow = true;
    const result = await useCase.execute(input());
    expect(result.instance).toEqual({ outcome: 'started', slug: 'memorias-postumas-de-bras-cubas' });
  });
});
