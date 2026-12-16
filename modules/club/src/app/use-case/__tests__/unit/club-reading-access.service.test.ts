import { ClubErrors, ClubReadingAccess, ClubStatus, MembershipStatus } from '../../../../index';
import {
  aMembership,
  aPrivateClub,
  aPublishedClub,
  CLUB_SLUG,
  MEMBER_ID,
  MODERATOR_ID,
  OWNER_ID,
  STRANGER_ID,
  ZONE,
} from '../mock/club-reading.fixture';
import { aCompleteDraft } from '../mock/club.fixture';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';
import { InMemoryMembershipRepository } from '../mock/in-memory-membership.repository';

describe('ClubReadingAccess', () => {
  let clubs: InMemoryClubRepository;
  let memberships: InMemoryMembershipRepository;
  let access: ClubReadingAccess;

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    memberships = new InMemoryMembershipRepository();
    access = new ClubReadingAccess(clubs.findBySlug, memberships);
  });

  test('an anonymous viewer of a public club sees it without membership or management', async () => {
    const club = clubs.seed(aPublishedClub());

    const result = await access.forViewing(CLUB_SLUG, null);

    expect(result.errors).toBeUndefined();
    expect(result.instance).toEqual({
      clubId: club.id,
      clubSlug: CLUB_SLUG,
      timeZone: ZONE,
      meetingCadence: 'monthly',
      isActiveMember: false,
      canManage: false,
    });
  });

  test('an anonymous viewer of a private club fails CLUB_READING_NOT_FOUND', async () => {
    clubs.seed(aPrivateClub());
    expect((await access.forViewing(CLUB_SLUG, null)).errors).toEqual([ClubErrors.CLUB_READING_NOT_FOUND]);
  });

  test('a person who left a private club fails CLUB_READING_NOT_FOUND', async () => {
    const club = clubs.seed(aPrivateClub());
    memberships.seed(aMembership(club, MEMBER_ID, 'member', { status: MembershipStatus.Left }));
    expect((await access.forViewing(CLUB_SLUG, MEMBER_ID)).errors).toEqual([ClubErrors.CLUB_READING_NOT_FOUND]);
  });

  test('an active member of a private club sees it', async () => {
    const club = clubs.seed(aPrivateClub());
    memberships.seed(aMembership(club, MEMBER_ID, 'member'));
    const result = await access.forViewing(CLUB_SLUG, MEMBER_ID);
    expect(result.instance).toMatchObject({ isActiveMember: true, canManage: false });
  });

  test('a draft club fails CLUB_NOT_FOUND, even for its creator', async () => {
    clubs.seed(aCompleteDraft({ status: ClubStatus.DRAFT }));
    expect((await access.forViewing(CLUB_SLUG, OWNER_ID)).errors).toEqual([ClubErrors.CLUB_NOT_FOUND]);
  });

  test('an unknown or malformed club slug fails CLUB_NOT_FOUND', async () => {
    expect((await access.forViewing('nenhum-clube', null)).errors).toEqual([ClubErrors.CLUB_NOT_FOUND]);
    expect((await access.forViewing('!!', null)).errors).toEqual([ClubErrors.CLUB_NOT_FOUND]);
  });

  test('the owner can manage', async () => {
    const club = clubs.seed(aPublishedClub());
    memberships.seed(aMembership(club, OWNER_ID, 'owner'));
    const result = await access.forViewing(CLUB_SLUG, OWNER_ID);
    expect(result.instance).toMatchObject({ isActiveMember: true, canManage: true });
  });

  test('a moderator manages only with the club.readings.manage grant', async () => {
    const club = clubs.seed(aPublishedClub());
    memberships.seed(aMembership(club, MODERATOR_ID, 'moderator', { permissions: ['club.readings.manage'] }));
    memberships.seed(aMembership(club, STRANGER_ID, 'moderator'));

    expect((await access.forViewing(CLUB_SLUG, MODERATOR_ID)).instance.canManage).toBe(true);
    expect((await access.forViewing(CLUB_SLUG, STRANGER_ID)).instance.canManage).toBe(false);
  });

  test('a suspended owner neither is an active member nor manages', async () => {
    const club = clubs.seed(aPublishedClub());
    memberships.seed(aMembership(club, OWNER_ID, 'owner', { status: MembershipStatus.Suspended }));
    const result = await access.forViewing(CLUB_SLUG, OWNER_ID);
    expect(result.instance).toMatchObject({ isActiveMember: false, canManage: false });
  });

  test('forManaging by a plain member fails CLUB_READING_FORBIDDEN', async () => {
    const club = clubs.seed(aPublishedClub());
    memberships.seed(aMembership(club, MEMBER_ID, 'member'));
    expect((await access.forManaging(CLUB_SLUG, MEMBER_ID)).errors).toEqual([ClubErrors.CLUB_READING_FORBIDDEN]);
  });

  test('forManaging by the owner answers the viewer', async () => {
    const club = clubs.seed(aPublishedClub());
    memberships.seed(aMembership(club, OWNER_ID, 'owner'));
    const result = await access.forManaging(CLUB_SLUG, OWNER_ID);
    expect(result.instance).toMatchObject({ clubId: club.id, canManage: true });
  });
});
