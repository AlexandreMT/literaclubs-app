import { CheckClubSlug, ClubErrors, ClubSlugResolver } from '../../../../index';
import { aCompleteDraft, aPublishedClubWithSlug, CREATOR_ID, OTHER_USER_ID } from '../mock/club.fixture';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';

describe('CheckClubSlug', () => {
  let clubs: InMemoryClubRepository;
  let useCase: CheckClubSlug;

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    useCase = new CheckClubSlug(clubs, new ClubSlugResolver(clubs));
  });

  test('a malformed slug fails CLUB_SLUG_INVALID', async () => {
    const result = await useCase.execute({ userId: CREATOR_ID, slug: 'Abc' });
    expect(result.errors).toEqual([ClubErrors.CLUB_SLUG_INVALID]);
  });

  test('a free slug is available', async () => {
    const result = await useCase.execute({ userId: CREATOR_ID, slug: 'clube-novo' });
    expect(result.instance).toEqual({ slug: 'clube-novo', available: true, suggestion: null });
  });

  test('a taken slug is not available and comes with a suggestion', async () => {
    clubs.seed(aPublishedClubWithSlug('clube-do-livro'));
    const result = await useCase.execute({ userId: CREATOR_ID, slug: 'clube-do-livro' });
    expect(result.instance).toEqual({ slug: 'clube-do-livro', available: false, suggestion: 'clube-do-livro-2' });
  });

  test('the person own open draft holding the slug counts as available', async () => {
    clubs.seed(aCompleteDraft({ slug: 'clube-do-livro' }));
    expect((await useCase.execute({ userId: CREATOR_ID, slug: 'clube-do-livro' })).instance.available).toBe(true);
    expect((await useCase.execute({ userId: OTHER_USER_ID, slug: 'clube-do-livro' })).instance.available).toBe(false);
  });

  test('a reserved slug is not available', async () => {
    const result = await useCase.execute({ userId: CREATOR_ID, slug: 'new' });
    expect(result.instance).toEqual({ slug: 'new', available: false, suggestion: 'new-2' });
  });
});
