import { ClubViewAssembler, GetCurrentClubDraft } from '../../../../index';
import { aCompleteDraft, CREATOR_ID, GENRE_A, OTHER_USER_ID } from '../mock/club.fixture';
import { FakeGenresByIdsQuery } from '../mock/fake-genres-by-ids.query';
import { FakeImageUrlsQuery } from '../mock/fake-image-urls.query';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';

describe('GetCurrentClubDraft', () => {
  let clubs: InMemoryClubRepository;
  let genres: FakeGenresByIdsQuery;
  let useCase: GetCurrentClubDraft;

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    genres = new FakeGenresByIdsQuery();
    genres.genres = [{ id: GENRE_A, key: 'fantasy', name: 'Fantasy' }];
    const views = new ClubViewAssembler(genres, new FakeImageUrlsQuery(), 'pt-BR');
    useCase = new GetCurrentClubDraft(clubs.findOpenDraft, views);
  });

  test('returns the open draft of the person', async () => {
    const draft = clubs.seed(aCompleteDraft());
    const result = await useCase.execute({ userId: CREATOR_ID });
    expect(result.instance).toMatchObject({ id: draft.id, slug: 'clube-do-livro', status: 'draft' });
  });

  test('forwards the requested locale to the view assembler', async () => {
    clubs.seed(aCompleteDraft({ genreIds: [GENRE_A] }));
    const result = await useCase.execute({ userId: CREATOR_ID, locale: 'es' });
    expect(result.instance?.genres).toEqual([{ id: GENRE_A, name: 'Fantasy' }]);
    expect(genres.calls).toEqual([{ ids: [GENRE_A], locale: 'es' }]);
  });

  test('returns null when there is none', async () => {
    clubs.seed(aCompleteDraft());
    const result = await useCase.execute({ userId: OTHER_USER_ID });
    expect(result.errors).toBeUndefined();
    expect(result.instance).toBeNull();
  });
});
