import { ClubCommandInput, ClubViewAssembler } from '../../../../index';
import { aCompleteDraft, COVER_ID, GENRE_A, GENRE_B } from '../mock/club.fixture';
import { FakeGenresByIdsQuery } from '../mock/fake-genres-by-ids.query';
import { FakeImageUrlsQuery } from '../mock/fake-image-urls.query';

describe('ClubViewAssembler', () => {
  let genres: FakeGenresByIdsQuery;
  let images: FakeImageUrlsQuery;
  let assembler: ClubViewAssembler;

  beforeEach(() => {
    genres = new FakeGenresByIdsQuery();
    genres.genres = [
      { id: GENRE_A, key: 'fantasy', name: 'Fantasía' },
      { id: GENRE_B, key: 'poetry', name: 'Poesía' },
    ];
    images = new FakeImageUrlsQuery();
    assembler = new ClubViewAssembler(genres, images, 'pt-BR');
  });

  test('passes an explicit locale to the genre query and keeps the saved genre order', async () => {
    images.known.add(COVER_ID);
    const record = ClubCommandInput.toRecord(aCompleteDraft({ genreIds: [GENRE_B, GENRE_A], coverMediaId: COVER_ID }));

    const result = await assembler.assemble(record, 'es');

    expect(result.isOk).toBe(true);
    expect(genres.calls).toEqual([{ ids: [GENRE_B, GENRE_A], locale: 'es' }]);
    expect(result.instance.genres).toEqual([
      { id: GENRE_B, name: 'Poesía' },
      { id: GENRE_A, name: 'Fantasía' },
    ]);
    expect(result.instance.coverUrl).toBe(`https://cdn.test/${COVER_ID}.webp`);
  });

  test('falls back to the constructor locale when locale is omitted', async () => {
    const record = ClubCommandInput.toRecord(aCompleteDraft({ genreIds: [GENRE_A] }));

    const result = await assembler.assemble(record);

    expect(result.isOk).toBe(true);
    expect(genres.calls).toEqual([{ ids: [GENRE_A], locale: 'pt-BR' }]);
  });
});
