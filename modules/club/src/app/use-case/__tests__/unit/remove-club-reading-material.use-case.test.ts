import { ClubErrors, ClubReadingAccess, RemoveClubReadingMaterial, type ClubReading } from '../../../../index';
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

describe('RemoveClubReadingMaterial', () => {
  let readings: InMemoryClubReadingRepository;
  let documents: FakeDocumentStoreProvider;
  let useCase: RemoveClubReadingMaterial;
  let reading: ClubReading;

  beforeEach(() => {
    const clubs = new InMemoryClubRepository();
    const memberships = new InMemoryMembershipRepository();
    readings = new InMemoryClubReadingRepository();
    documents = new FakeDocumentStoreProvider();
    const club = clubs.seed(aPublishedClub());
    memberships.seed(aMembership(club, OWNER_ID, 'owner'));
    memberships.seed(aMembership(club, MEMBER_ID, 'member'));
    reading = readings.seed(withFile(aReading(club), FILE_A, 0));
    useCase = new RemoveClubReadingMaterial(
      new ClubReadingAccess(clubs.findBySlug, memberships),
      readings,
      documents,
      () => READING_NOW,
    );
  });

  const base = { clubSlug: CLUB_SLUG, readingSlug: READING_SLUG };

  test('removes the material, saves, then removes its document', async () => {
    const result = await useCase.execute({ ...base, userId: OWNER_ID, materialId: reading.materials[0]!.id! });
    expect(result.errors).toBeUndefined();
    expect(result.instance).toEqual({ orphanedMediaId: null });
    expect(readings.get(reading.id).materials).toEqual([]);
    expect(documents.removed).toEqual([{ mediaId: FILE_A }]);
  });

  test('a document the store fails to remove is reported as orphaned without failing the command', async () => {
    documents.failingRemovals.add(FILE_A);
    const result = await useCase.execute({ ...base, userId: OWNER_ID, materialId: reading.materials[0]!.id! });
    expect(result.instance).toEqual({ orphanedMediaId: FILE_A });
    expect(readings.get(reading.id).materials).toEqual([]);
  });

  test('a failed save removes no file', async () => {
    readings.failOnSave = ClubErrors.CLUB_READING_CONFLICT;
    const result = await useCase.execute({ ...base, userId: OWNER_ID, materialId: reading.materials[0]!.id! });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_CONFLICT]);
    expect(documents.removed).toEqual([]);
  });

  test('an unknown material fails CLUB_READING_MATERIAL_NOT_FOUND', async () => {
    const result = await useCase.execute({
      ...base,
      userId: OWNER_ID,
      materialId: '99999999-9999-4999-8999-999999999990',
    });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_MATERIAL_NOT_FOUND]);
  });

  test('a plain member fails CLUB_READING_FORBIDDEN', async () => {
    const result = await useCase.execute({ ...base, userId: MEMBER_ID, materialId: reading.materials[0]!.id! });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_FORBIDDEN]);
    expect(documents.removed).toEqual([]);
  });
});
