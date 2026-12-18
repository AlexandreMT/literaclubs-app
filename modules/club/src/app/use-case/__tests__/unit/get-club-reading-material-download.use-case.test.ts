import {
  ClubErrors,
  ClubReadingAccess,
  ClubReadingMaterialKind,
  ClubReadingVideoRole,
  GetClubReadingMaterialDownload,
  type ClubReading,
} from '../../../../index';
import {
  aMembership,
  aPublishedClub,
  aReading,
  CLUB_SLUG,
  MEMBER_ID,
  OWNER_ID,
  STRANGER_ID,
  at,
  withFile,
} from '../mock/club-reading.fixture';
import { FakeDocumentStoreProvider } from '../mock/fake-document-store.provider';
import { InMemoryClubReadingRepository } from '../mock/in-memory-club-reading.repository';
import { InMemoryClubRepository } from '../mock/in-memory-club.repository';
import { InMemoryMembershipRepository } from '../mock/in-memory-membership.repository';

const READING_SLUG = 'memorias-postumas-de-bras-cubas';
const FILE_STAGE = 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1';
const FILE_WHOLE = 'c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3';

describe('GetClubReadingMaterialDownload', () => {
  let readings: InMemoryClubReadingRepository;
  let now: Date;
  let useCase: GetClubReadingMaterialDownload;
  let reading: ClubReading;
  let clubs: InMemoryClubRepository;
  let memberships: InMemoryMembershipRepository;
  let documents: FakeDocumentStoreProvider;

  beforeEach(() => {
    clubs = new InMemoryClubRepository();
    memberships = new InMemoryMembershipRepository();
    readings = new InMemoryClubReadingRepository();
    const club = clubs.seed(aPublishedClub());
    memberships.seed(aMembership(club, OWNER_ID, 'owner'));
    memberships.seed(aMembership(club, MEMBER_ID, 'member'));
    // Stage 2 starts on 2026-12-21 (the day after stage 1 is discussed).
    reading = readings.seed(withFile(withFile(aReading(club, { stages: 2 }), FILE_STAGE, 1), FILE_WHOLE, null));
    now = at('2026-12-20', '23:30');
    documents = new FakeDocumentStoreProvider();
    useCase = new GetClubReadingMaterialDownload(
      new ClubReadingAccess(clubs.findBySlug, memberships),
      readings,
      documents,
      () => now,
    );
  });

  const stageMaterial = () => reading.materials.find((m) => m.mediaId === FILE_STAGE)!.id!;
  const wholeMaterial = () => reading.materials.find((m) => m.mediaId === FILE_WHOLE)!.id!;
  const run = (userId: string | null, materialId: string) =>
    useCase.execute({ userId, clubSlug: CLUB_SLUG, readingSlug: READING_SLUG, materialId });

  test('a non-member of a public club fails CLUB_READING_FORBIDDEN', async () => {
    const result = await run(STRANGER_ID, wholeMaterial());
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_FORBIDDEN]);
  });

  test('an anonymous visitor fails CLUB_READING_FORBIDDEN', async () => {
    const result = await run(null, wholeMaterial());
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_FORBIDDEN]);
  });

  test('a member before the stage starts gets not_yet_available with the date (club zone)', async () => {
    const result = await run(MEMBER_ID, stageMaterial());
    expect(result.instance).toEqual({ outcome: 'not_yet_available', availableOn: '2026-12-21' });
  });

  test('a member on the day the stage starts gets the download url', async () => {
    now = at('2026-12-21', '00:30');
    const result = await run(MEMBER_ID, stageMaterial());
    expect(result.instance).toEqual({ outcome: 'ready', url: `https://private.test/${FILE_STAGE}` });
  });

  test('a manager gets the download the day before', async () => {
    const result = await run(OWNER_ID, stageMaterial());
    expect(result.instance).toEqual({ outcome: 'ready', url: `https://private.test/${FILE_STAGE}` });
  });

  test('a whole-reading material is ready for any member', async () => {
    const result = await run(MEMBER_ID, wholeMaterial());
    expect(result.instance).toEqual({ outcome: 'ready', url: `https://private.test/${FILE_WHOLE}` });
  });

  test('a concluded reading still serves its materials', async () => {
    reading = readings.seed(reading.conclude(now).instance);
    const result = await run(MEMBER_ID, wholeMaterial());
    expect(result.instance).toMatchObject({ outcome: 'ready' });
  });

  test('a concluded reading serves a stage material before its planned start', async () => {
    reading = readings.seed(reading.conclude(now).instance);
    const result = await run(MEMBER_ID, stageMaterial());
    expect(result.instance).toEqual({ outcome: 'ready', url: `https://private.test/${FILE_STAGE}` });
  });

  test('a link answers its own url', async () => {
    const added = reading.addMaterial(
      {
        stageId: null,
        kind: ClubReadingMaterialKind.Link,
        title: 'Resenha',
        url: 'https://example.com/r',
        mediaId: null,
        addedBy: OWNER_ID,
      },
      now,
    );
    readings.seed(added.instance.reading);
    const result = await run(MEMBER_ID, added.instance.materialId);
    expect(result.instance).toEqual({ outcome: 'ready', url: 'https://example.com/r' });
  });

  test('a video answers its own canonical url', async () => {
    const added = reading.addMaterial(
      {
        stageId: null,
        kind: ClubReadingMaterialKind.Video,
        videoRole: ClubReadingVideoRole.Recording,
        title: 'Gravação',
        url: 'https://youtu.be/dQw4w9WgXcQ',
        mediaId: null,
        addedBy: OWNER_ID,
      },
      now,
    );
    readings.seed(added.instance.reading);
    const result = await run(MEMBER_ID, added.instance.materialId);
    expect(result.instance).toEqual({ outcome: 'ready', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
  });

  test('an unknown material fails CLUB_READING_MATERIAL_NOT_FOUND', async () => {
    const result = await run(MEMBER_ID, '99999999-9999-4999-8999-999999999990');
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_MATERIAL_NOT_FOUND]);
  });

  test('a file whose media is gone fails CLUB_READING_MATERIAL_NOT_FOUND', async () => {
    documents.missingMedia.add(FILE_WHOLE);
    const result = await run(MEMBER_ID, wholeMaterial());
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_MATERIAL_NOT_FOUND]);
  });
});
