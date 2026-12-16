import { ClubErrors, ClubReadingAccess, RemoveClubReading, type ClubReading } from '../../../../index';
import {
  aMembership,
  aPublishedClub,
  aReading,
  CLUB_SLUG,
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
const FILE_WHOLE = 'c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3';

describe('RemoveClubReading', () => {
  let readings: InMemoryClubReadingRepository;
  let documents: FakeDocumentStoreProvider;
  let reading: ClubReading;
  let now: Date;
  let useCase: RemoveClubReading;

  beforeEach(() => {
    const clubs = new InMemoryClubRepository();
    const memberships = new InMemoryMembershipRepository();
    readings = new InMemoryClubReadingRepository();
    documents = new FakeDocumentStoreProvider();
    const club = clubs.seed(aPublishedClub());
    memberships.seed(aMembership(club, OWNER_ID, 'owner'));
    reading = readings.seed(withFile(withFile(aReading(club, { stages: 2 }), FILE_A, 0), FILE_WHOLE, null));
    now = READING_NOW;
    useCase = new RemoveClubReading(
      new ClubReadingAccess(clubs.findBySlug, memberships),
      readings,
      documents,
      () => now,
    );
  });

  test('soft-deletes the reading and removes every file', async () => {
    const result = await useCase.execute({ userId: OWNER_ID, clubSlug: CLUB_SLUG, readingSlug: READING_SLUG });

    expect(result.errors).toBeUndefined();
    expect(result.instance).toEqual({ orphanedMediaIds: [] });
    expect(readings.get(reading.id).deletedAt).toEqual(READING_NOW);
    expect(documents.removed).toEqual([{ mediaId: FILE_A }, { mediaId: FILE_WHOLE }]);
  });

  test('a reading with a past discussion fails CLUB_READING_HAS_HISTORY and keeps its files', async () => {
    now = new Date('2026-12-21T12:00:00.000Z');
    const result = await useCase.execute({ userId: OWNER_ID, clubSlug: CLUB_SLUG, readingSlug: READING_SLUG });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_HAS_HISTORY]);
    expect(readings.get(reading.id).deletedAt).toBeNull();
    expect(documents.removed).toEqual([]);
  });
});
