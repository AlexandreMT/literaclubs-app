import { ClubSlugResolver } from '../../../../index';
import { aCompleteDraft, aPublishedClubWithSlug } from '../mock/club.fixture';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';

describe('ClubSlugResolver', () => {
  let clubs: InMemoryClubRepository;
  let resolver: ClubSlugResolver;

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    resolver = new ClubSlugResolver(clubs);
  });

  test('a slug nobody holds is free', async () => {
    const result = await resolver.resolve({ candidate: 'clube-novo', clubId: null, city: null });
    expect(result.instance).toEqual({ free: true });
  });

  test('the club own slug is free for it', async () => {
    const own = clubs.seed(aCompleteDraft({ slug: 'clube-do-livro' }));
    const result = await resolver.resolve({ candidate: 'clube-do-livro', clubId: own.id, city: null });
    expect(result.instance).toEqual({ free: true });
  });

  test('a slug held by another club is not free and suggests the next number', async () => {
    clubs.seed(aPublishedClubWithSlug('clube-do-livro'));
    const result = await resolver.resolve({ candidate: 'clube-do-livro', clubId: null, city: null });
    expect(result.instance).toEqual({ free: false, suggestion: 'clube-do-livro-2' });
  });

  test('a reserved slug is not free and suggests new-2', async () => {
    const result = await resolver.resolve({ candidate: 'new', clubId: null, city: null });
    expect(result.instance).toEqual({ free: false, suggestion: 'new-2' });
  });

  test('the city candidate is suggested first when free', async () => {
    clubs.seed(aPublishedClubWithSlug('clube-do-livro'));
    const result = await resolver.resolve({ candidate: 'clube-do-livro', clubId: null, city: 'Belo Horizonte - MG' });
    expect(result.instance).toEqual({ free: false, suggestion: 'clube-do-livro-belo-horizonte-mg' });
  });

  test('skips taken candidates', async () => {
    clubs.seed(aPublishedClubWithSlug('clube-do-livro', 'f0000000-0000-4000-8000-000000000001'));
    clubs.seed(aPublishedClubWithSlug('clube-do-livro-2', 'f0000000-0000-4000-8000-000000000002'));
    const result = await resolver.resolve({ candidate: 'clube-do-livro', clubId: null, city: null });
    expect(result.instance).toEqual({ free: false, suggestion: 'clube-do-livro-3' });
  });

  test('makes one repository call per resolve', async () => {
    clubs.seed(aPublishedClubWithSlug('clube-do-livro'));
    await resolver.resolve({ candidate: 'clube-do-livro', clubId: null, city: 'Recife' });
    expect(clubs.findSlugHoldersCalls).toHaveLength(1);
    expect(clubs.findSlugHoldersCalls[0]).toEqual(
      expect.arrayContaining(['clube-do-livro', 'clube-do-livro-recife', 'clube-do-livro-2', 'clube-do-livro-99']),
    );
  });

  test('when every numbered candidate is taken, suggests a random suffix', async () => {
    clubs.seed(aPublishedClubWithSlug('club', 'f0000000-0000-4000-8000-000000000000'));
    for (let number = 2; number <= 99; number += 1) {
      const id = `f0000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
      clubs.seed(aPublishedClubWithSlug(`club-${number}`, id));
    }
    const result = await resolver.resolve({ candidate: 'club', clubId: null, city: null });
    expect(result.instance).toEqual({ free: false, suggestion: expect.stringMatching(/^club-[0-9a-f]{6}$/) });
  });
});
