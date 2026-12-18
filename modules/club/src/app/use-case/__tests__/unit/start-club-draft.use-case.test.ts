import { ClubErrors, ClubSlugResolver, ClubViewAssembler, StartClubDraft } from '../../../../index';
import { aPublishedClubWithSlug, CREATOR_ID, NOW, OTHER_USER_ID } from '../mock/club.fixture';
import { FakeGenresByIdsQuery } from '../mock/fake-genres-by-ids.query';
import { FakeImageUrlsQuery } from '../mock/fake-image-urls.query';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';

describe('StartClubDraft', () => {
  let clubs: InMemoryClubRepository;
  let views: ClubViewAssembler;
  let useCase: StartClubDraft;

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    views = new ClubViewAssembler(new FakeGenresByIdsQuery(), new FakeImageUrlsQuery(), 'pt-BR');
    useCase = new StartClubDraft(clubs, new ClubSlugResolver(clubs), views, () => NOW);
  });

  test('creates a draft with the slug from the name', async () => {
    const result = await useCase.execute({ userId: CREATOR_ID, name: 'Sertões e Veredas' });

    expect(result.errors).toBeUndefined();
    expect(result.instance.slugConflict).toBeNull();
    expect(result.instance.draft).toMatchObject({
      name: 'Sertões e Veredas',
      slug: 'sertoes-e-veredas',
      slugCustomized: false,
      status: 'draft',
      furthestStep: 'identity',
      genres: [],
      coverUrl: null,
    });
    expect(result.instance.draft).not.toHaveProperty('creatorId');
    expect(clubs.get(result.instance.draft.id).creatorId).toBe(CREATOR_ID);
  });

  test('a second draft of the same person fails CLUB_DRAFT_EXISTS', async () => {
    await useCase.execute({ userId: CREATOR_ID, name: 'Sertões e Veredas' });
    const second = await useCase.execute({ userId: CREATOR_ID, name: 'Outro clube' });
    expect(second.errors).toEqual([ClubErrors.CLUB_DRAFT_EXISTS]);
  });

  test('the index violation on create also answers CLUB_DRAFT_EXISTS', async () => {
    clubs.failOnCreate = ClubErrors.CLUB_DRAFT_EXISTS;
    const result = await useCase.execute({ userId: CREATOR_ID, name: 'Sertões e Veredas' });
    expect(result.errors).toEqual([ClubErrors.CLUB_DRAFT_EXISTS]);
  });

  test('a taken slug saves the draft without slug and answers the conflict', async () => {
    clubs.seed(aPublishedClubWithSlug('sertoes-e-veredas'));

    const result = await useCase.execute({ userId: CREATOR_ID, name: 'Sertões e Veredas' });

    expect(result.errors).toBeUndefined();
    expect(result.instance.draft.slug).toBeNull();
    expect(result.instance.slugConflict).toEqual({ slug: 'sertoes-e-veredas', suggestion: 'sertoes-e-veredas-2' });
    expect(clubs.get(result.instance.draft.id).props.slug).toBeNull();
  });

  test('a name without a usable slug falls back to club', async () => {
    const result = await useCase.execute({ userId: CREATOR_ID, name: 'Oi' });
    expect(result.instance.draft.slug).toBe('club');
  });

  test('a reserved slug is never assigned', async () => {
    const result = await useCase.execute({ userId: OTHER_USER_ID, name: 'New' });
    expect(result.instance.draft.slug).toBeNull();
    expect(result.instance.slugConflict).toEqual({ slug: 'new', suggestion: 'new-2' });
  });

  test('an empty name fails CLUB_NAME_TOO_SHORT', async () => {
    const result = await useCase.execute({ userId: CREATOR_ID, name: '' });
    expect(result.errors).toEqual([ClubErrors.CLUB_NAME_TOO_SHORT]);
    expect(clubs.items.size).toBe(0);
  });

  test('forwards input.locale to the view assembler', async () => {
    const assembleSpy = jest.spyOn(views, 'assemble');
    await useCase.execute({ userId: CREATOR_ID, name: 'Sertões e Veredas', locale: 'en' });
    expect(assembleSpy).toHaveBeenCalledWith(expect.objectContaining({ name: 'Sertões e Veredas' }), 'en');
  });
});
