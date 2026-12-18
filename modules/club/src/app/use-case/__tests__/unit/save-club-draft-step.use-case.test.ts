import { Id } from '@literaclubs/shared';
import {
  ClubErrors,
  ClubSlugResolver,
  ClubStatus,
  ClubStep,
  ClubViewAssembler,
  SaveClubDraftStep,
} from '../../../../index';
import {
  aCompleteDraft,
  aPublishedClubWithSlug,
  CREATOR_ID,
  GENRE_A,
  GENRE_B,
  NOW,
  OTHER_USER_ID,
} from '../mock/club.fixture';
import { FakeGenresByIdsQuery } from '../mock/fake-genres-by-ids.query';
import { FakeImageUrlsQuery } from '../mock/fake-image-urls.query';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';

describe('SaveClubDraftStep', () => {
  let clubs: InMemoryClubRepository;
  let genres: FakeGenresByIdsQuery;
  let useCase: SaveClubDraftStep;
  let clubId: string;

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    genres = new FakeGenresByIdsQuery();
    genres.genres = [
      { id: GENRE_A, key: 'fantasy', name: 'Fantasia' },
      { id: GENRE_B, key: 'poetry', name: 'Poesia' },
    ];
    const views = new ClubViewAssembler(genres, new FakeImageUrlsQuery(), 'pt-BR');
    useCase = new SaveClubDraftStep(clubs, genres, new ClubSlugResolver(clubs), views, 'pt-BR', () => NOW);
    clubId = clubs.seed(aCompleteDraft({ furthestStep: ClubStep.IDENTITY })).id;
  });

  test('another person draft fails CLUB_NOT_FOUND', async () => {
    const result = await useCase.execute({ userId: OTHER_USER_ID, clubId, step: 'identity', changes: { name: 'X' } });
    expect(result.errors).toEqual([ClubErrors.CLUB_NOT_FOUND]);
  });

  test('an unknown or malformed id fails CLUB_NOT_FOUND', async () => {
    expect(
      (await useCase.execute({ userId: CREATOR_ID, clubId: Id.createUUID(), step: 'identity', changes: {} })).errors,
    ).toEqual([ClubErrors.CLUB_NOT_FOUND]);
    expect(
      (await useCase.execute({ userId: CREATOR_ID, clubId: 'nope', step: 'identity', changes: {} })).errors,
    ).toEqual([ClubErrors.CLUB_NOT_FOUND]);
  });

  test('an unknown step fails CLUB_STEP_INVALID', async () => {
    const result = await useCase.execute({ userId: CREATOR_ID, clubId, step: 'colors', changes: {} });
    expect(result.errors).toEqual([ClubErrors.CLUB_STEP_INVALID]);
  });

  test('renaming moves the slug while it is not customized', async () => {
    const result = await useCase.execute({
      userId: CREATOR_ID,
      clubId,
      step: 'identity',
      changes: { name: 'Leitores de Domingo' },
    });

    expect(result.errors).toBeUndefined();
    expect(result.instance.slugConflict).toBeNull();
    expect(result.instance.draft).toMatchObject({ name: 'Leitores de Domingo', slug: 'leitores-de-domingo' });
    expect(clubs.get(clubId).props.slug).toBe('leitores-de-domingo');
  });

  test('renaming does not move the slug after a suggestion was accepted', async () => {
    await useCase.execute({
      userId: CREATOR_ID,
      clubId,
      step: 'identity',
      slug: 'clube-do-livro-belo-horizonte-mg',
      changes: {},
    });
    const result = await useCase.execute({
      userId: CREATOR_ID,
      clubId,
      step: 'identity',
      changes: { name: 'Leitores de Domingo' },
    });

    expect(result.instance.draft).toMatchObject({
      name: 'Leitores de Domingo',
      slug: 'clube-do-livro-belo-horizonte-mg',
      slugCustomized: true,
    });
  });

  test('renaming to a taken slug keeps the previous slug, saves the fields and answers the conflict', async () => {
    clubs.seed(aPublishedClubWithSlug('sertoes-e-veredas'));

    const result = await useCase.execute({
      userId: CREATOR_ID,
      clubId,
      step: 'identity',
      changes: { name: 'Sertões e Veredas', description: 'Guimarães Rosa e cia.' },
    });

    expect(result.errors).toBeUndefined();
    expect(result.instance.draft).toMatchObject({
      name: 'Sertões e Veredas',
      description: 'Guimarães Rosa e cia.',
      slug: 'clube-do-livro',
    });
    expect(result.instance.slugConflict).toEqual({
      slug: 'sertoes-e-veredas',
      suggestion: 'sertoes-e-veredas-belo-horizonte-mg',
    });
    expect(clubs.get(clubId).props.name).toBe('Sertões e Veredas');
  });

  test('a draft without a slug claims the one its unchanged name gives when it is free', async () => {
    const id = clubs.seed(
      aCompleteDraft({ id: Id.createUUID(), creatorId: OTHER_USER_ID, name: 'Grande Sertão', slug: null }),
    ).id;

    const result = await useCase.execute({
      userId: OTHER_USER_ID,
      clubId: id,
      step: 'identity',
      changes: { name: 'Grande Sertão' },
    });

    expect(result.instance.slugConflict).toBeNull();
    expect(result.instance.draft).toMatchObject({ slug: 'grande-sertao', slugCustomized: false });
    expect(clubs.get(id).props.slug).toBe('grande-sertao');
  });

  test('a draft without a slug whose unchanged name gives a taken one answers the conflict again', async () => {
    clubs.seed(aPublishedClubWithSlug('sertoes-e-veredas'));
    const id = clubs.seed(
      aCompleteDraft({ id: Id.createUUID(), creatorId: OTHER_USER_ID, name: 'Sertões e Veredas', slug: null }),
    ).id;

    const result = await useCase.execute({
      userId: OTHER_USER_ID,
      clubId: id,
      step: 'identity',
      changes: { name: 'Sertões e Veredas' },
    });

    expect(result.errors).toBeUndefined();
    expect(result.instance.draft.slug).toBeNull();
    expect(result.instance.slugConflict).toEqual({
      slug: 'sertoes-e-veredas',
      suggestion: 'sertoes-e-veredas-belo-horizonte-mg',
    });
  });

  test('renaming to a reserved word keeps the previous slug and answers the conflict', async () => {
    const result = await useCase.execute({ userId: CREATOR_ID, clubId, step: 'identity', changes: { name: 'New' } });
    expect(result.instance.draft.slug).toBe('clube-do-livro');
    expect(result.instance.slugConflict).toEqual({ slug: 'new', suggestion: 'new-belo-horizonte-mg' });
  });

  test('accepting a suggested slug sets slugCustomized', async () => {
    const result = await useCase.execute({
      userId: CREATOR_ID,
      clubId,
      step: 'identity',
      slug: 'clube-do-livro-belo-horizonte-mg',
      changes: {},
    });

    expect(result.instance.slugConflict).toBeNull();
    expect(result.instance.draft).toMatchObject({ slug: 'clube-do-livro-belo-horizonte-mg', slugCustomized: true });
  });

  test('accepting a slug taken in the meantime keeps the current one and answers a new suggestion', async () => {
    clubs.seed(aPublishedClubWithSlug('clube-do-livro-belo-horizonte-mg'));
    const result = await useCase.execute({
      userId: CREATOR_ID,
      clubId,
      step: 'identity',
      slug: 'clube-do-livro-belo-horizonte-mg',
      changes: { description: 'Nova descrição.' },
    });

    expect(result.instance.draft).toMatchObject({
      slug: 'clube-do-livro',
      slugCustomized: false,
      description: 'Nova descrição.',
    });
    expect(result.instance.slugConflict).toEqual({
      slug: 'clube-do-livro-belo-horizonte-mg',
      suggestion: 'clube-do-livro-belo-horizonte-mg-belo-horizonte-mg',
    });
  });

  test('accepting a reserved or malformed slug is refused', async () => {
    const reserved = await useCase.execute({ userId: CREATOR_ID, clubId, step: 'identity', slug: 'new', changes: {} });
    expect(reserved.instance.draft.slug).toBe('clube-do-livro');
    expect(reserved.instance.slugConflict).toEqual({ slug: 'new', suggestion: 'new-belo-horizonte-mg' });

    const malformed = await useCase.execute({ userId: CREATOR_ID, clubId, step: 'identity', slug: 'Abc', changes: {} });
    expect(malformed.errors).toEqual([ClubErrors.CLUB_SLUG_INVALID]);
  });

  test('an unknown genre fails GENRE_NOT_FOUND', async () => {
    const result = await useCase.execute({
      userId: CREATOR_ID,
      clubId,
      step: 'audience',
      changes: { genreIds: [GENRE_A, Id.createUUID()] },
    });
    expect(result.errors).toEqual([ClubErrors.GENRE_NOT_FOUND]);
  });

  test('six genres fail CLUB_GENRE_LIMIT before calling the catalog', async () => {
    const result = await useCase.execute({
      userId: CREATOR_ID,
      clubId,
      step: 'audience',
      changes: { genreIds: Array.from({ length: 6 }, () => Id.createUUID()) },
    });
    expect(result.errors).toEqual([ClubErrors.CLUB_GENRE_LIMIT]);
    expect(genres.calls).toHaveLength(0);
  });

  test('the saved genres come back in the saved order with their names', async () => {
    const result = await useCase.execute({
      userId: CREATOR_ID,
      clubId,
      step: 'audience',
      changes: { genreIds: [GENRE_B, GENRE_A] },
    });

    expect(result.errors).toBeUndefined();
    expect(result.instance.draft.genres).toEqual([
      { id: GENRE_B, name: 'Poesia' },
      { id: GENRE_A, name: 'Fantasia' },
    ]);
    expect(result.instance.draft).not.toHaveProperty('genreIds');
    expect(genres.calls[0]).toEqual({ ids: [GENRE_B, GENRE_A], locale: 'pt-BR' });
  });

  test('forwards input.locale to both genre validation and view assembly', async () => {
    const result = await useCase.execute({
      userId: CREATOR_ID,
      clubId,
      step: 'audience',
      changes: { genreIds: [GENRE_A] },
      locale: 'es',
    });

    expect(result.errors).toBeUndefined();
    expect(genres.calls).toEqual([
      { ids: [GENRE_A], locale: 'es' },
      { ids: [GENRE_A], locale: 'es' },
    ]);
  });

  test('advance defaults to true and advance: false keeps furthestStep', async () => {
    const kept = await useCase.execute({ userId: CREATOR_ID, clubId, step: 'identity', advance: false, changes: {} });
    expect(kept.instance.draft.furthestStep).toBe('identity');

    const advanced = await useCase.execute({ userId: CREATOR_ID, clubId, step: 'identity', changes: {} });
    expect(advanced.instance.draft.furthestStep).toBe('audience');
  });

  test('a published club fails CLUB_NOT_DRAFT', async () => {
    clubs.seed(aCompleteDraft({ status: ClubStatus.PUBLISHED, memberCount: 1, publishedAt: NOW }));
    const result = await useCase.execute({ userId: CREATOR_ID, clubId, step: 'meetings', changes: {} });
    expect(result.errors).toEqual([ClubErrors.CLUB_NOT_DRAFT]);
  });
});
