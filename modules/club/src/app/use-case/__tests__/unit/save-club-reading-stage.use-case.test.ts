import {
  CLUB_READING_STAGE_SAVED_EVENT,
  ClubErrors,
  ClubReadingAccess,
  SaveClubReadingStage,
  type ClubReading,
  type SaveClubReadingStageInput,
} from '../../../../index';
import {
  aMembership,
  aPublishedClub,
  aReading,
  at,
  CLUB_SLUG,
  MEMBER_ID,
  OWNER_ID,
  READING_NOW,
  stageFields,
} from '../mock/club-reading.fixture';
import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import { InMemoryClubReadingRepository } from '../mock/in-memory-club-reading.repository';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';
import { InMemoryMembershipRepository } from '../mock/in-memory-membership.repository';

const READING_SLUG = 'memorias-postumas-de-bras-cubas';

describe('SaveClubReadingStage', () => {
  let readings: InMemoryClubReadingRepository;
  let memberships: InMemoryMembershipRepository;
  let events: FakeEventPublisher;
  let useCase: SaveClubReadingStage;
  let reading: ClubReading;

  function input(overrides: Partial<SaveClubReadingStageInput> = {}): SaveClubReadingStageInput {
    return {
      userId: OWNER_ID,
      clubSlug: CLUB_SLUG,
      readingSlug: READING_SLUG,
      stage: stageFields({ pageFrom: 149, pageTo: 250, discussionDate: '2027-01-03' }),
      expectedUpdatedAt: readings.get(reading.id).updatedAt.toISOString(),
      ...overrides,
    };
  }

  beforeEach(() => {
    const clubs = new InMemoryClubRepository();
    memberships = new InMemoryMembershipRepository();
    readings = new InMemoryClubReadingRepository();
    events = new FakeEventPublisher();
    const club = clubs.seed(aPublishedClub());
    memberships.seed(aMembership(club, OWNER_ID, 'owner'));
    memberships.seed(aMembership(club, MEMBER_ID, 'member'));
    reading = readings.seed(aReading(club));
    useCase = new SaveClubReadingStage(
      new ClubReadingAccess(clubs.findBySlug, memberships),
      readings,
      events,
      () => READING_NOW,
    );
  });

  test('without a stage id it appends the stage and publishes its position', async () => {
    const result = await useCase.execute(input());

    expect(result.errors).toBeUndefined();
    const saved = readings.get(reading.id);
    const added = saved.stages[1];
    expect(result.instance).toEqual({ outcome: 'saved', stageId: added?.id });
    expect(added).toMatchObject({ position: 2, pageFrom: 149, pageTo: 250, discussionAt: at('2027-01-03', '19:30') });
    expect(saved.updatedAt).toEqual(READING_NOW);
    expect(events.published).toEqual([
      {
        name: CLUB_READING_STAGE_SAVED_EVENT,
        occurredAt: READING_NOW,
        payload: { clubId: reading.clubId, clubReadingId: reading.id, stageId: added?.id, position: 2 },
      },
    ]);
  });

  test('with a stage id it updates that stage', async () => {
    const stageId = reading.stages[0]!.id!;
    const result = await useCase.execute(
      input({ stageId, stage: stageFields({ pageTo: 120, chapterFrom: 1, chapterTo: 30, discussionTime: '20:00' }) }),
    );

    expect(result.instance).toEqual({ outcome: 'saved', stageId });
    expect(readings.get(reading.id).stages[0]).toMatchObject({
      pageTo: 120,
      chapterFrom: 1,
      chapterTo: 30,
      discussionAt: at('2026-12-20', '20:00'),
    });
    expect(events.published[0]?.payload).toMatchObject({ stageId, position: 1 });
  });

  test('startsOn on stage 1 moves the start of the reading', async () => {
    const stageId = reading.stages[0]!.id!;
    const result = await useCase.execute(input({ stageId, startsOn: '2026-11-29', stage: stageFields() }));
    expect(result.errors).toBeUndefined();
    expect(readings.get(reading.id).startsOn).toBe('2026-11-29');
  });

  test('startsOn on a new stage fails CLUB_READING_STARTS_ON_INVALID', async () => {
    const result = await useCase.execute(input({ startsOn: '2026-11-29' }));
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_STARTS_ON_INVALID]);
  });

  test('a schedule violation is rejected and nothing is saved', async () => {
    const result = await useCase.execute(
      input({ stage: stageFields({ pageFrom: 100, pageTo: 250, discussionDate: '2027-01-03' }) }),
    );
    expect(result.instance).toMatchObject({
      outcome: 'rejected',
      violation: { code: ClubErrors.CLUB_READING_STAGE_OVERLAP },
    });
    expect(readings.get(reading.id).stages).toHaveLength(1);
    expect(events.published).toEqual([]);
  });

  test('a change saved by someone else after loading fails CLUB_READING_CONFLICT', async () => {
    const original = readings.save.bind(readings);
    readings.save = async (changed, expectedUpdatedAt) => {
      readings.touch(reading.id, new Date('2026-11-01T11:59:00.000Z'));
      return original(changed, expectedUpdatedAt);
    };

    const result = await useCase.execute(input());

    expect(result.errors).toEqual([ClubErrors.CLUB_READING_CONFLICT]);
    expect(readings.get(reading.id).stages).toHaveLength(1);
    expect(events.published).toEqual([]);
  });

  test('a form loaded before another save (stale expectedUpdatedAt) fails CLUB_READING_CONFLICT and saves nothing', async () => {
    const stale = reading.updatedAt.toISOString();
    readings.touch(reading.id, new Date('2026-11-01T11:59:00.000Z'));

    const result = await useCase.execute(input({ expectedUpdatedAt: stale }));

    expect(result.errors).toEqual([ClubErrors.CLUB_READING_CONFLICT]);
    expect(readings.get(reading.id).stages).toHaveLength(1);
    expect(events.published).toEqual([]);
  });

  test('a malformed expectedUpdatedAt fails CLUB_READING_CONFLICT', async () => {
    const result = await useCase.execute(input({ expectedUpdatedAt: 'not-a-date' }));
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_CONFLICT]);
    expect(readings.get(reading.id).stages).toHaveLength(1);
  });

  test('a concluded reading fails CLUB_READING_CONCLUDED', async () => {
    readings.seed(reading.conclude(READING_NOW).instance);
    const result = await useCase.execute(input());
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_CONCLUDED]);
  });

  test('an unknown reading fails CLUB_READING_NOT_FOUND', async () => {
    const result = await useCase.execute(input({ readingSlug: 'outro-livro' }));
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_NOT_FOUND]);
  });

  test('a plain member fails CLUB_READING_FORBIDDEN', async () => {
    const result = await useCase.execute(input({ userId: MEMBER_ID }));
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_FORBIDDEN]);
  });

  test('an impossible discussion date fails CLUB_READING_DISCUSSION_INVALID', async () => {
    const result = await useCase.execute(input({ stage: stageFields({ discussionDate: '2027-02-30' }) }));
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_DISCUSSION_INVALID]);
  });
});
