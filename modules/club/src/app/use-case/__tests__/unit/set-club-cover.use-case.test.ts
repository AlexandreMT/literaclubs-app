import { ClubErrors, ClubStatus, SetClubCover } from '../../../../index';
import { aCompleteDraft, COVER_ID, CREATOR_ID, NOW, OTHER_USER_ID } from '../mock/club.fixture';
import { FakeImageStoreProvider, STORED_MEDIA_ID } from '../mock/fake-image-store.provider';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';

describe('SetClubCover', () => {
  const bytes = new Uint8Array([1, 2, 3]);
  let clubs: InMemoryClubRepository;
  let images: FakeImageStoreProvider;
  let useCase: SetClubCover;

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    images = new FakeImageStoreProvider();
    useCase = new SetClubCover(clubs, images, () => NOW);
  });

  test('a first cover is stored for the creator and set on the draft', async () => {
    const draft = clubs.seed(aCompleteDraft());

    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id, bytes });

    expect(result.errors).toBeUndefined();
    expect(result.instance).toEqual({
      coverMediaId: STORED_MEDIA_ID,
      coverUrl: 'https://cdn.test/cover.webp',
      orphanedMediaId: null,
    });
    expect(images.stored).toEqual([{ ownerId: CREATOR_ID, purpose: 'club-cover', bytes }]);
    expect(clubs.get(draft.id).props.coverMediaId).toBe(STORED_MEDIA_ID);
    expect(images.removed).toEqual([]);
  });

  test('replacing a cover removes the previous one', async () => {
    const draft = clubs.seed(aCompleteDraft({ coverMediaId: COVER_ID }));

    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id, bytes });

    expect(result.instance?.orphanedMediaId).toBeNull();
    expect(images.removed).toEqual([{ mediaId: COVER_ID, ownerId: CREATOR_ID }]);
    expect(clubs.get(draft.id).props.coverMediaId).toBe(STORED_MEDIA_ID);
  });

  test('a refused image fails with the media code and leaves the club unchanged', async () => {
    images.failOnStore = 'IMAGE_NOT_LANDSCAPE';
    const draft = clubs.seed(aCompleteDraft({ coverMediaId: COVER_ID }));

    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id, bytes });

    expect(result.errors).toEqual(['IMAGE_NOT_LANDSCAPE']);
    expect(clubs.get(draft.id).props.coverMediaId).toBe(COVER_ID);
    expect(images.removed).toEqual([]);
  });

  test('a failed club save removes the new image and fails', async () => {
    const draft = clubs.seed(aCompleteDraft({ coverMediaId: COVER_ID }));
    clubs.failOnSave = 'DB_DOWN';

    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id, bytes });

    expect(result.errors).toEqual(['DB_DOWN']);
    expect(images.removed).toEqual([{ mediaId: STORED_MEDIA_ID, ownerId: CREATOR_ID }]);
    expect(clubs.get(draft.id).props.coverMediaId).toBe(COVER_ID);
  });

  test('a failed removal of the previous cover reports it as orphaned', async () => {
    images.failOnRemove = 'STORAGE_DOWN';
    const draft = clubs.seed(aCompleteDraft({ coverMediaId: COVER_ID }));

    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id, bytes });

    expect(result.errors).toBeUndefined();
    expect(result.instance?.orphanedMediaId).toBe(COVER_ID);
    expect(clubs.get(draft.id).props.coverMediaId).toBe(STORED_MEDIA_ID);
  });

  test('a rejecting provider on the previous removal is an orphan, not a failure', async () => {
    images.throwOnRemove = true;
    const draft = clubs.seed(aCompleteDraft({ coverMediaId: COVER_ID }));

    const result = await useCase.execute({ userId: CREATOR_ID, clubId: draft.id, bytes });

    expect(result.errors).toBeUndefined();
    expect(result.instance?.orphanedMediaId).toBe(COVER_ID);
  });

  test('a published club fails CLUB_NOT_DRAFT and never reaches the store', async () => {
    const club = clubs.seed(aCompleteDraft({ status: ClubStatus.PUBLISHED, memberCount: 1, publishedAt: NOW }));
    const result = await useCase.execute({ userId: CREATOR_ID, clubId: club.id, bytes });
    expect(result.errors).toEqual([ClubErrors.CLUB_NOT_DRAFT]);
    expect(images.stored).toEqual([]);
  });

  test('another person draft fails CLUB_NOT_FOUND and never reaches the store', async () => {
    const draft = clubs.seed(aCompleteDraft());
    const result = await useCase.execute({ userId: OTHER_USER_ID, clubId: draft.id, bytes });
    expect(result.errors).toEqual([ClubErrors.CLUB_NOT_FOUND]);
    expect(images.stored).toEqual([]);
  });
});
