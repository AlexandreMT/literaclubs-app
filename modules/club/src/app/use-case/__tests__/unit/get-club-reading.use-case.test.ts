import {
  ClubErrors,
  ClubReadingAccess,
  ClubReadingViewAssembler,
  GetClubReading,
  ClubReadingState,
} from '../../../../index';
import {
  aMembership,
  aPrivateClub,
  aPublishedClub,
  aReadingOn,
  at,
  CLUB_SLUG,
  MEMBER_ID,
  OWNER_ID,
  STRANGER_ID,
  withFile,
  WORK_ID,
  WORK_TITLE,
} from '../mock/club-reading.fixture';
import { FakeAccountDirectoryQuery } from '../mock/fake-account-directory.query';
import { FakeDocumentInfoQuery } from '../mock/fake-document-info.query';
import { FakeWorkEditionsQuery } from '../mock/fake-work-editions.query';
import { FakeWorkSummariesQuery } from '../mock/fake-work-summaries.query';
import { InMemoryClubReadingRepository } from '../mock/in-memory-club-reading.repository';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';
import { InMemoryMembershipRepository } from '../mock/in-memory-membership.repository';

const READING_SLUG = 'memorias';
const WHOLE_FILE = 'c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3';

describe('GetClubReading', () => {
  let clubs: InMemoryClubRepository;
  let memberships: InMemoryMembershipRepository;
  let readings: InMemoryClubReadingRepository;
  let useCase: GetClubReading;

  function arrange(club = aPublishedClub()): void {
    clubs.seed(club);
    memberships.seed(aMembership(club, OWNER_ID, 'owner'));
    memberships.seed(aMembership(club, MEMBER_ID, 'member'));
    readings.seed(
      withFile(
        aReadingOn(club, {
          slug: READING_SLUG,
          startsOn: '2026-12-01',
          discussions: ['2026-12-08', '2026-12-20'],
        }),
        WHOLE_FILE,
        null,
      ),
    );
  }

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    memberships = new InMemoryMembershipRepository();
    readings = new InMemoryClubReadingRepository();
    const works = new FakeWorkSummariesQuery();
    works.add({
      workId: WORK_ID,
      title: WORK_TITLE,
      authors: ['Machado de Assis'],
      unreviewed: false,
      defaultEdition: null,
    });
    const views = new ClubReadingViewAssembler(
      works,
      new FakeWorkEditionsQuery(),
      new FakeDocumentInfoQuery(),
      new FakeAccountDirectoryQuery(),
    );
    useCase = new GetClubReading(
      new ClubReadingAccess(clubs.findBySlug, memberships),
      readings.findReading,
      views,
      () => at('2026-12-15', '12:00'),
    );
  });

  const run = (viewerId: string | null, readingSlug = READING_SLUG) =>
    useCase.execute({ clubSlug: CLUB_SLUG, readingSlug, viewerId });

  test('an anonymous visitor of a public club sees the stages but no materials', async () => {
    arrange();
    const result = await run(null);

    expect(result.errors).toBeUndefined();
    expect(result.instance).toMatchObject({
      slug: READING_SLUG,
      clubSlug: CLUB_SLUG,
      state: ClubReadingState.InProgress,
      wholeReadingMaterials: null,
      canManage: false,
    });
    expect(result.instance.stages.map((stage) => stage.position)).toEqual([1, 2]);
  });

  test('a member sees the whole-reading materials', async () => {
    arrange();
    const result = await run(MEMBER_ID);
    expect(result.instance.wholeReadingMaterials).toHaveLength(1);
  });

  test('a manager is told so', async () => {
    arrange();
    const result = await run(OWNER_ID);
    expect(result.instance.canManage).toBe(true);
  });

  test('a private club fails CLUB_READING_NOT_FOUND for a non-member', async () => {
    arrange(aPrivateClub());
    expect((await run(STRANGER_ID)).errors).toEqual([ClubErrors.CLUB_READING_NOT_FOUND]);
    expect((await run(null)).errors).toEqual([ClubErrors.CLUB_READING_NOT_FOUND]);
  });

  test('an unknown reading slug fails CLUB_READING_NOT_FOUND', async () => {
    arrange();
    expect((await run(MEMBER_ID, 'outra-leitura')).errors).toEqual([ClubErrors.CLUB_READING_NOT_FOUND]);
  });

  test('a removed reading fails CLUB_READING_NOT_FOUND', async () => {
    arrange();
    const stored = [...readings.items.values()][0]!;
    readings.seed(stored.cloneWith({ deletedAt: at('2026-12-02', '10:00') }).instance);
    expect((await run(MEMBER_ID)).errors).toEqual([ClubErrors.CLUB_READING_NOT_FOUND]);
  });

  test('an unknown club fails CLUB_NOT_FOUND', async () => {
    arrange();
    const result = await useCase.execute({ clubSlug: 'outro-clube', readingSlug: READING_SLUG, viewerId: null });
    expect(result.errors).toEqual([ClubErrors.CLUB_NOT_FOUND]);
  });
});
