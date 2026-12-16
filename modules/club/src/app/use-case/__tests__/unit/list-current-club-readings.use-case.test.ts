import { ClubErrors, ClubReadingAccess, ClubReadingViewAssembler, ListCurrentClubReadings } from '../../../../index';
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

describe('ListCurrentClubReadings', () => {
  let clubs: InMemoryClubRepository;
  let memberships: InMemoryMembershipRepository;
  let readings: InMemoryClubReadingRepository;
  let useCase: ListCurrentClubReadings;

  function arrange(club = aPublishedClub()): void {
    clubs.seed(club);
    memberships.seed(aMembership(club, OWNER_ID, 'owner'));
    memberships.seed(aMembership(club, MEMBER_ID, 'member'));
    readings.seed(
      aReadingOn(club, { slug: 'aguardando', startsOn: '2026-11-01', discussions: ['2026-11-15', '2026-12-01'] }),
    );
    readings.seed(
      aReadingOn(club, { slug: 'dia-20', startsOn: '2026-12-01', discussions: ['2026-12-10', '2026-12-20'] }),
    );
    readings.seed(aReadingOn(club, { slug: 'agendada', startsOn: '2026-12-16', discussions: ['2026-12-19'] }));
    readings.seed(aReadingOn(club, { slug: 'dia-18', startsOn: '2026-12-01', discussions: ['2026-12-18'] }));
    const done = aReadingOn(club, { slug: 'concluida', startsOn: '2026-10-01', discussions: ['2026-10-20'] });
    readings.seed(done.conclude(at('2026-10-21', '10:00')).instance);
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
    useCase = new ListCurrentClubReadings(
      new ClubReadingAccess(clubs.findBySlug, memberships),
      readings.findCurrent,
      views,
      () => at('2026-12-15', '12:00'),
    );
  });

  const run = (viewerId: string | null) => useCase.execute({ clubSlug: CLUB_SLUG, viewerId });

  test('lists the live readings soonest discussion first, a scheduled one by its stage 1, an awaiting one last', async () => {
    arrange();
    const result = await run(MEMBER_ID);

    expect(result.errors).toBeUndefined();
    expect(result.instance.canManage).toBe(false);
    expect(result.instance.readings.map((reading) => reading.slug)).toEqual([
      'dia-18',
      'agendada',
      'dia-20',
      'aguardando',
    ]);
  });

  test('tells a manager they may manage', async () => {
    arrange();
    expect((await run(OWNER_ID)).instance.canManage).toBe(true);
  });

  test('an anonymous visitor of a public club sees the list', async () => {
    arrange();
    expect((await run(null)).instance.readings).toHaveLength(4);
  });

  test('a club with no live reading answers an empty list', async () => {
    clubs.seed(aPublishedClub());
    expect((await run(null)).instance).toEqual({ canManage: false, readings: [] });
  });

  test('a private club fails CLUB_READING_NOT_FOUND for a non-member', async () => {
    arrange(aPrivateClub());
    expect((await run(STRANGER_ID)).errors).toEqual([ClubErrors.CLUB_READING_NOT_FOUND]);
  });
});
