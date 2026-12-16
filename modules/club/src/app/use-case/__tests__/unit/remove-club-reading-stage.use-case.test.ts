import { ClubErrors, ClubReadingAccess, RemoveClubReadingStage, type ClubReading } from '../../../../index';
import {
  aMembership,
  aPublishedClub,
  aReading,
  CLUB_SLUG,
  MEMBER_ID,
  OWNER_ID,
  READING_NOW,
  withFile,
} from '../mock/club-reading.fixture';
import { FakeDocumentStoreProvider } from '../mock/fake-document-store.provider';
import { InMemoryClubReadingRepository } from '../mock/in-memory-club-reading.repository';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';
import { InMemoryMembershipRepository } from '../mock/in-memory-membership.repository';

const READING_SLUG = 'memorias-postumas-de-bras-cubas';
const FILE_A = 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1';
const FILE_B = 'b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2';
const FILE_WHOLE = 'c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3';

describe('RemoveClubReadingStage', () => {
  let readings: InMemoryClubReadingRepository;
  let documents: FakeDocumentStoreProvider;
  let useCase: RemoveClubReadingStage;
  let reading: ClubReading;

  beforeEach(() => {
    const clubs = new InMemoryClubRepository();
    const memberships = new InMemoryMembershipRepository();
    readings = new InMemoryClubReadingRepository();
    documents = new FakeDocumentStoreProvider();
    const club = clubs.seed(aPublishedClub());
    memberships.seed(aMembership(club, OWNER_ID, 'owner'));
    memberships.seed(aMembership(club, MEMBER_ID, 'member'));
    reading = readings.seed(
      withFile(withFile(withFile(aReading(club, { stages: 2 }), FILE_A, 1), FILE_B, 1), FILE_WHOLE, null),
    );
    useCase = new RemoveClubReadingStage(
      new ClubReadingAccess(clubs.findBySlug, memberships),
      readings,
      documents,
      () => READING_NOW,
    );
  });

  function version(): string {
    return readings.get(reading.id).updatedAt.toISOString();
  }

  function stage2Id(): string {
    return reading.stages[1]!.id!;
  }

  test('removes the stage and then its files through the document store', async () => {
    const result = await useCase.execute({
      userId: OWNER_ID,
      clubSlug: CLUB_SLUG,
      readingSlug: READING_SLUG,
      stageId: stage2Id(),
      expectedUpdatedAt: version(),
    });

    expect(result.errors).toBeUndefined();
    expect(result.instance).toEqual({ orphanedMediaIds: [] });
    const saved = readings.get(reading.id);
    expect(saved.stages).toHaveLength(1);
    expect(saved.materials.map((material) => material.mediaId)).toEqual([FILE_WHOLE]);
    expect(documents.removed).toEqual([{ mediaId: FILE_A }, { mediaId: FILE_B }]);
  });

  test('a file the store fails to remove is reported as orphaned without failing the command', async () => {
    documents.failingRemovals.add(FILE_A);
    const result = await useCase.execute({
      userId: OWNER_ID,
      clubSlug: CLUB_SLUG,
      readingSlug: READING_SLUG,
      stageId: stage2Id(),
      expectedUpdatedAt: version(),
    });
    expect(result.instance).toEqual({ orphanedMediaIds: [FILE_A] });
    expect(readings.get(reading.id).stages).toHaveLength(1);
  });

  test('a store that throws reports every file as orphaned', async () => {
    documents.throwOnRemove = true;
    const result = await useCase.execute({
      userId: OWNER_ID,
      clubSlug: CLUB_SLUG,
      readingSlug: READING_SLUG,
      stageId: stage2Id(),
      expectedUpdatedAt: version(),
    });
    expect(result.instance).toEqual({ orphanedMediaIds: [FILE_A, FILE_B] });
  });

  test('a stale expectedUpdatedAt fails CLUB_READING_CONFLICT, keeps the stage and removes no file', async () => {
    const stale = version();
    readings.touch(reading.id, new Date('2026-11-01T11:59:00.000Z'));
    const result = await useCase.execute({
      userId: OWNER_ID,
      clubSlug: CLUB_SLUG,
      readingSlug: READING_SLUG,
      stageId: stage2Id(),
      expectedUpdatedAt: stale,
    });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_CONFLICT]);
    expect(readings.get(reading.id).stages).toHaveLength(2);
    expect(documents.removed).toEqual([]);
  });

  test('a failed save removes no file', async () => {
    readings.failOnSave = ClubErrors.CLUB_READING_CONFLICT;
    const result = await useCase.execute({
      userId: OWNER_ID,
      clubSlug: CLUB_SLUG,
      readingSlug: READING_SLUG,
      stageId: stage2Id(),
      expectedUpdatedAt: version(),
    });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_CONFLICT]);
    expect(documents.removed).toEqual([]);
  });

  test('a plain member fails CLUB_READING_FORBIDDEN', async () => {
    const result = await useCase.execute({
      userId: MEMBER_ID,
      clubSlug: CLUB_SLUG,
      readingSlug: READING_SLUG,
      stageId: stage2Id(),
      expectedUpdatedAt: version(),
    });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_FORBIDDEN]);
    expect(documents.removed).toEqual([]);
  });
});
