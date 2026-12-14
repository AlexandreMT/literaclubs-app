import { ClubErrors, ClubStatus, PublishClub } from '../../../../index';
import { aCompleteDraft, CREATOR_ID, NOW, OTHER_USER_ID } from '../mock/club.fixture';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';
import { InMemoryMembershipRepository } from '../mock/in-memory-membership.repository';
import { InMemoryTransactionManager } from '../mock/in-memory-transaction.manager';

describe('PublishClub', () => {
  let clubs: InMemoryClubRepository;
  let memberships: InMemoryMembershipRepository;
  let useCase: PublishClub;

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    memberships = new InMemoryMembershipRepository();
    useCase = new PublishClub(clubs, memberships, new InMemoryTransactionManager([clubs, memberships]), () => NOW);
  });

  test('publishes a complete draft and makes the creator its owner', async () => {
    const draft = clubs.seed(aCompleteDraft());

    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id });

    expect(result.errors).toBeUndefined();
    expect(result.instance).toEqual({ outcome: 'published', slug: 'clube-do-livro' });
    const club = clubs.get(draft.id);
    expect(club.status).toBe(ClubStatus.PUBLISHED);
    expect(club.props.memberCount).toBe(1);
    expect(club.props.publishedAt).toEqual(NOW);
    const owned = [...memberships.items.values()];
    expect(owned).toHaveLength(1);
    const [owner] = owned;
    expect(owner?.props.clubId).toBe(draft.id);
    expect(owner?.props.accountId).toBe(CREATOR_ID);
    expect(owner?.props.role).toBe('owner');
    expect(owner?.props.periods).toHaveLength(1);
    expect(owner?.props.periods[0]?.leftAt).toBeNull();
  });

  test('an incomplete draft answers the missing fields and writes nothing', async () => {
    const draft = clubs.seed(aCompleteDraft({ description: null, rules: null }));

    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id });

    expect(result.errors).toBeUndefined();
    expect(result.instance).toEqual({ outcome: 'incomplete', missingFields: ['description', 'rules'] });
    expect(clubs.get(draft.id).status).toBe(ClubStatus.DRAFT);
    expect(memberships.items.size).toBe(0);
  });

  test('another person draft fails CLUB_NOT_FOUND', async () => {
    const draft = clubs.seed(aCompleteDraft());
    const result = await useCase.execute({ userId: OTHER_USER_ID, clubId: draft.id });
    expect(result.errors).toEqual([ClubErrors.CLUB_NOT_FOUND]);
    expect(memberships.items.size).toBe(0);
  });

  test('an already published club fails CLUB_NOT_DRAFT', async () => {
    const club = clubs.seed(aCompleteDraft({ status: ClubStatus.PUBLISHED, memberCount: 1, publishedAt: NOW }));
    const result = await useCase.execute({ userId: CREATOR_ID, clubId: club.id });
    expect(result.errors).toEqual([ClubErrors.CLUB_NOT_DRAFT]);
    expect(memberships.items.size).toBe(0);
  });

  test('a failed owner membership leaves the club a draft', async () => {
    memberships.failOnCreate = 'DB_DOWN';
    const draft = clubs.seed(aCompleteDraft());

    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id });

    expect(result.errors).toEqual(['DB_DOWN']);
    expect(clubs.get(draft.id).status).toBe(ClubStatus.DRAFT);
    expect(memberships.items.size).toBe(0);
  });

  test('a slug taken meanwhile fails CLUB_SLUG_TAKEN and writes no membership', async () => {
    const draft = clubs.seed(aCompleteDraft());
    clubs.failOnSave = ClubErrors.CLUB_SLUG_TAKEN;
    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id });
    expect(result.errors).toEqual([ClubErrors.CLUB_SLUG_TAKEN]);
    expect(memberships.items.size).toBe(0);
  });
});
