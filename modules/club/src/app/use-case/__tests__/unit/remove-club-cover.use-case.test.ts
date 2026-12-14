import { ClubErrors, ClubStatus, RemoveClubCover } from '../../../../index';
import { aCompleteDraft, COVER_ID, CREATOR_ID, NOW, OTHER_USER_ID } from '../mock/club.fixture';
import { FakeImageStoreProvider } from '../mock/fake-image-store.provider';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';

describe('RemoveClubCover', () => {
  let clubs: InMemoryClubRepository;
  let images: FakeImageStoreProvider;
  let useCase: RemoveClubCover;

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    images = new FakeImageStoreProvider();
    useCase = new RemoveClubCover(clubs, images, () => NOW);
  });

  test('clears the cover and removes the asset', async () => {
    const draft = clubs.seed(aCompleteDraft({ coverMediaId: COVER_ID }));

    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id });

    expect(result.errors).toBeUndefined();
    expect(result.instance).toEqual({ orphanedMediaId: null });
    expect(clubs.get(draft.id).props.coverMediaId).toBeNull();
    expect(images.removed).toEqual([{ mediaId: COVER_ID, ownerId: CREATOR_ID }]);
  });

  test('a draft without cover succeeds without touching the store', async () => {
    const draft = clubs.seed(aCompleteDraft());
    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id });
    expect(result.instance).toEqual({ orphanedMediaId: null });
    expect(images.removed).toEqual([]);
  });

  test('a failed or rejected removal still clears the cover and reports the orphan', async () => {
    for (const mode of ['fail', 'throw'] as const) {
      images.failOnRemove = mode === 'fail' ? 'STORAGE_DOWN' : undefined;
      images.throwOnRemove = mode === 'throw';
      const draft = clubs.seed(aCompleteDraft({ coverMediaId: COVER_ID }));

      const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id });

      expect(result.errors).toBeUndefined();
      expect(result.instance).toEqual({ orphanedMediaId: COVER_ID });
      expect(clubs.get(draft.id).props.coverMediaId).toBeNull();
    }
  });

  test('a failed club save keeps the asset', async () => {
    const draft = clubs.seed(aCompleteDraft({ coverMediaId: COVER_ID }));
    clubs.failOnSave = 'DB_DOWN';
    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id });
    expect(result.errors).toEqual(['DB_DOWN']);
    expect(images.removed).toEqual([]);
  });

  test('a published club fails CLUB_NOT_DRAFT', async () => {
    const club = clubs.seed(
      aCompleteDraft({ coverMediaId: COVER_ID, status: ClubStatus.PUBLISHED, memberCount: 1, publishedAt: NOW }),
    );
    const result = await useCase.execute({ userId: CREATOR_ID, clubId: club.id });
    expect(result.errors).toEqual([ClubErrors.CLUB_NOT_DRAFT]);
    expect(images.removed).toEqual([]);
  });

  test('another person draft fails CLUB_NOT_FOUND', async () => {
    const draft = clubs.seed(aCompleteDraft({ coverMediaId: COVER_ID }));
    const result = await useCase.execute({ userId: OTHER_USER_ID, clubId: draft.id });
    expect(result.errors).toEqual([ClubErrors.CLUB_NOT_FOUND]);
  });
});
