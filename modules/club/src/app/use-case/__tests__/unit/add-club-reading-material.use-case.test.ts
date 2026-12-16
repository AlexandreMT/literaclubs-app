import {
  AddClubReadingMaterial,
  CLUB_READING_MATERIAL_ADDED_EVENT,
  ClubErrors,
  ClubReadingAccess,
  type ClubReading,
} from '../../../../index';
import {
  aMembership,
  aPublishedClub,
  aReading,
  CLUB_SLUG,
  MEMBER_ID,
  OWNER_ID,
  READING_NOW,
} from '../mock/club-reading.fixture';
import { FakeDocumentStoreProvider, STORED_DOCUMENT_ID } from '../mock/fake-document-store.provider';
import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import { InMemoryClubReadingRepository } from '../mock/in-memory-club-reading.repository';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';
import { InMemoryMembershipRepository } from '../mock/in-memory-membership.repository';

const READING_SLUG = 'memorias-postumas-de-bras-cubas';
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46]);

describe('AddClubReadingMaterial', () => {
  let readings: InMemoryClubReadingRepository;
  let documents: FakeDocumentStoreProvider;
  let events: FakeEventPublisher;
  let useCase: AddClubReadingMaterial;
  let reading: ClubReading;

  beforeEach(() => {
    const clubs = new InMemoryClubRepository();
    const memberships = new InMemoryMembershipRepository();
    readings = new InMemoryClubReadingRepository();
    documents = new FakeDocumentStoreProvider();
    events = new FakeEventPublisher();
    const club = clubs.seed(aPublishedClub());
    memberships.seed(aMembership(club, OWNER_ID, 'owner'));
    memberships.seed(aMembership(club, MEMBER_ID, 'member'));
    reading = readings.seed(aReading(club, { stages: 2 }));
    useCase = new AddClubReadingMaterial(
      new ClubReadingAccess(clubs.findBySlug, memberships),
      readings,
      documents,
      events,
      () => READING_NOW,
    );
  });

  const base = { userId: OWNER_ID, clubSlug: CLUB_SLUG, readingSlug: READING_SLUG };

  test('a PDF is stored for the reading material purpose, then saved, and the event carries the stage', async () => {
    const stageId = reading.stages[1]!.id!;
    const result = await useCase.execute({ ...base, stageId, title: 'Guia de leitura', file: PDF });

    expect(result.errors).toBeUndefined();
    expect(documents.stored).toEqual([{ ownerId: OWNER_ID, purpose: 'club-reading-material', bytes: PDF }]);
    const saved = readings.get(reading.id);
    expect(saved.materials).toHaveLength(1);
    expect(saved.materials[0]).toMatchObject({ id: result.instance.materialId, stageId, mediaId: STORED_DOCUMENT_ID });
    expect(events.published).toHaveLength(1);
    expect(events.published[0]).toMatchObject({
      name: CLUB_READING_MATERIAL_ADDED_EVENT,
      payload: { clubId: reading.clubId, clubReadingId: reading.id, materialId: result.instance.materialId, stageId },
    });
  });

  test('a link of the whole reading is saved without touching the store and the event has no stage', async () => {
    const result = await useCase.execute({ ...base, stageId: null, title: 'Resenha', url: 'https://example.com/a' });

    expect(result.errors).toBeUndefined();
    expect(documents.stored).toEqual([]);
    expect(readings.get(reading.id).materials[0]).toMatchObject({ url: 'https://example.com/a', mediaId: null });
    expect(events.published[0]!.payload).not.toHaveProperty('stageId');
  });

  test('a too long title fails before the document store is called', async () => {
    const result = await useCase.execute({ ...base, stageId: null, title: 'x'.repeat(500), file: PDF });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_MATERIAL_TITLE_TOO_LONG]);
    expect(documents.stored).toEqual([]);
  });

  test('the store error comes back unchanged and nothing is saved', async () => {
    documents.failOnStore = 'DOCUMENT_INVALID_TYPE';
    const result = await useCase.execute({ ...base, stageId: null, title: 'Guia', file: PDF });
    expect(result.errors).toEqual(['DOCUMENT_INVALID_TYPE']);
    expect(readings.get(reading.id).materials).toEqual([]);
    expect(events.published).toEqual([]);
  });

  test('a failing save removes the stored file and answers the save error', async () => {
    readings.failOnSave = ClubErrors.CLUB_READING_CONFLICT;
    const result = await useCase.execute({ ...base, stageId: null, title: 'Guia', file: PDF });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_CONFLICT]);
    expect(documents.removed).toEqual([{ mediaId: STORED_DOCUMENT_ID }]);
    expect(events.published).toEqual([]);
  });

  test('both a file and a url fail CLUB_READING_MATERIAL_KIND_INVALID', async () => {
    const result = await useCase.execute({ ...base, stageId: null, title: 'Guia', file: PDF, url: 'https://a.co' });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_MATERIAL_KIND_INVALID]);
    expect(documents.stored).toEqual([]);
  });

  test('neither a file nor a url fail CLUB_READING_MATERIAL_KIND_INVALID', async () => {
    const result = await useCase.execute({ ...base, stageId: null, title: 'Guia' });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_MATERIAL_KIND_INVALID]);
  });

  test('a plain member fails CLUB_READING_FORBIDDEN', async () => {
    const result = await useCase.execute({ ...base, userId: MEMBER_ID, stageId: null, title: 'Guia', file: PDF });
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_FORBIDDEN]);
    expect(documents.stored).toEqual([]);
  });
});
