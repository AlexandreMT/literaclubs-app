import { ClubErrors, ClubStatus, ClubViewAssembler, GetClubBySlug } from '../../../../index';
import { aCompleteDraft, COVER_ID, CREATOR_ID, GENRE_A, NOW, OTHER_USER_ID } from '../mock/club.fixture';
import { FakeGenresByIdsQuery } from '../mock/fake-genres-by-ids.query';
import { FakeImageUrlsQuery } from '../mock/fake-image-urls.query';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';

describe('GetClubBySlug', () => {
  let clubs: InMemoryClubRepository;
  let genres: FakeGenresByIdsQuery;
  let images: FakeImageUrlsQuery;
  let useCase: GetClubBySlug;

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    genres = new FakeGenresByIdsQuery();
    genres.genres = [{ id: GENRE_A, key: 'fantasy', name: 'Fantasy' }];
    images = new FakeImageUrlsQuery();
    useCase = new GetClubBySlug(clubs.findBySlug, new ClubViewAssembler(genres, images, 'pt-BR'));
  });

  test('a published club is shown to an anonymous viewer, without creatorId', async () => {
    clubs.seed(aCompleteDraft({ status: ClubStatus.PUBLISHED, memberCount: 1, publishedAt: NOW }));
    const result = await useCase.execute({ slug: 'clube-do-livro', viewerId: null });

    expect(result.errors).toBeUndefined();
    expect(result.instance).toMatchObject({ slug: 'clube-do-livro', status: 'published', coverUrl: null });
    expect(result.instance).not.toHaveProperty('creatorId');
    expect(result.instance).not.toHaveProperty('coverMediaId');
  });

  test('a draft is shown to its creator only', async () => {
    clubs.seed(aCompleteDraft());
    expect((await useCase.execute({ slug: 'clube-do-livro', viewerId: CREATOR_ID })).instance.status).toBe('draft');
    expect((await useCase.execute({ slug: 'clube-do-livro', viewerId: OTHER_USER_ID })).errors).toEqual([
      ClubErrors.CLUB_NOT_FOUND,
    ]);
    expect((await useCase.execute({ slug: 'clube-do-livro', viewerId: null })).errors).toEqual([
      ClubErrors.CLUB_NOT_FOUND,
    ]);
  });

  test('an unknown slug fails CLUB_NOT_FOUND', async () => {
    expect((await useCase.execute({ slug: 'nada-aqui', viewerId: null })).errors).toEqual([ClubErrors.CLUB_NOT_FOUND]);
  });

  test('the cover URL comes from the image query', async () => {
    images.known.add(COVER_ID);
    clubs.seed(
      aCompleteDraft({ coverMediaId: COVER_ID, status: ClubStatus.PUBLISHED, memberCount: 1, publishedAt: NOW }),
    );
    const result = await useCase.execute({ slug: 'clube-do-livro', viewerId: null });
    expect(result.instance.coverUrl).toBe(`https://cdn.test/${COVER_ID}.webp`);
  });

  test('forwards input.locale to the view assembler', async () => {
    clubs.seed(aCompleteDraft({ genreIds: [GENRE_A], status: ClubStatus.PUBLISHED, memberCount: 1, publishedAt: NOW }));
    const result = await useCase.execute({ slug: 'clube-do-livro', viewerId: null, locale: 'en' });
    expect(result.instance.genres).toEqual([{ id: GENRE_A, name: 'Fantasy' }]);
    expect(genres.calls).toEqual([{ ids: [GENRE_A], locale: 'en' }]);
  });
});
