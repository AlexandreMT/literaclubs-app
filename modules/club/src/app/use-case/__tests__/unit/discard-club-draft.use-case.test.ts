import { ClubErrors, ClubStatus, DiscardClubDraft } from '../../../../index';
import { aCompleteDraft, COVER_ID, CREATOR_ID, NOW, OTHER_USER_ID } from '../mock/club.fixture';
import { FakeImageStoreProvider } from '../mock/fake-image-store.provider';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';

describe('DiscardClubDraft', () => {
  let clubs: InMemoryClubRepository;
  let images: FakeImageStoreProvider;
  let useCase: DiscardClubDraft;

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    images = new FakeImageStoreProvider();
    useCase = new DiscardClubDraft(clubs, images, () => NOW);
  });

  test('marks the draft deleted and removes the cover', async () => {
    const draft = clubs.seed(aCompleteDraft({ coverMediaId: COVER_ID }));

    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id });

    expect(result.errors).toBeUndefined();
    expect(result.instance).toEqual({ orphanedMediaId: null });
    expect(clubs.get(draft.id).deletedAt).toEqual(NOW);
    expect(images.removed).toEqual([{ mediaId: COVER_ID, ownerId: CREATOR_ID }]);
  });

  test('a draft without cover removes nothing', async () => {
    const draft = clubs.seed(aCompleteDraft());
    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id });
    expect(result.instance).toEqual({ orphanedMediaId: null });
    expect(images.removed).toEqual([]);
  });

  test('a failed cover removal still discards and reports the orphaned media', async () => {
    images.failOnRemove = 'STORAGE_DOWN';
    const draft = clubs.seed(aCompleteDraft({ coverMediaId: COVER_ID }));

    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id });

    expect(result.errors).toBeUndefined();
    expect(result.instance).toEqual({ orphanedMediaId: COVER_ID });
    expect(clubs.get(draft.id).deletedAt).toEqual(NOW);
  });

  test('another person draft fails CLUB_NOT_FOUND', async () => {
    const draft = clubs.seed(aCompleteDraft({ coverMediaId: COVER_ID }));
    const result = await useCase.execute({ userId: OTHER_USER_ID, clubId: draft.id });
    expect(result.errors).toEqual([ClubErrors.CLUB_NOT_FOUND]);
    expect(clubs.get(draft.id).deletedAt).toBeNull();
    expect(images.removed).toEqual([]);
  });

  test('an already discarded draft fails CLUB_NOT_FOUND', async () => {
    const draft = clubs.seed(aCompleteDraft());
    await useCase.execute({ userId: CREATOR_ID, clubId: draft.id });
    expect((await useCase.execute({ userId: CREATOR_ID, clubId: draft.id })).errors).toEqual([
      ClubErrors.CLUB_NOT_FOUND,
    ]);
  });

  test('a published club fails CLUB_NOT_DRAFT', async () => {
    const club = clubs.seed(aCompleteDraft({ status: ClubStatus.PUBLISHED, memberCount: 1, publishedAt: NOW }));
    const result = await useCase.execute({ userId: CREATOR_ID, clubId: club.id });
    expect(result.errors).toEqual([ClubErrors.CLUB_NOT_DRAFT]);
  });
});
