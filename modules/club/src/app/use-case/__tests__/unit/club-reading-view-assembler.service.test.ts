import {
  ClubErrors,
  ClubReadingMaterialKind,
  ClubReadingStageStatus,
  ClubReadingState,
  ClubReadingVideoRole,
  ClubReadingViewAssembler,
  type ClubReading,
  type ClubReadingViewer,
} from '../../../../index';
import {
  aPublishedClub,
  aReadingOn,
  anEdition,
  at,
  EDITION_ID,
  MEMBER_ID,
  OTHER_EDITION_ID,
  OWNER_ID,
  STRANGER_ID,
  withFile,
  WORK_ID,
  WORK_TITLE,
  ZONE,
} from '../mock/club-reading.fixture';
import { FakeAccountDirectoryQuery } from '../mock/fake-account-directory.query';
import { FakeDocumentInfoQuery } from '../mock/fake-document-info.query';
import { FakeWorkEditionsQuery } from '../mock/fake-work-editions.query';
import { FakeWorkSummariesQuery } from '../mock/fake-work-summaries.query';
import { toReadingRecord } from '../mock/in-memory-club-reading.repository';

const STAGE_3_FILE = 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1';
const WHOLE_FILE = 'c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3';
const DAY_BEFORE_STAGE_3 = at('2026-12-15', '12:00');
const STAGE_3_START = at('2026-12-21', '00:30');

function viewer(overrides: Partial<ClubReadingViewer> = {}): ClubReadingViewer {
  return {
    clubId: aPublishedClub().id,
    clubSlug: 'clube-do-livro',
    timeZone: ZONE,
    meetingCadence: 'monthly',
    isActiveMember: true,
    canManage: false,
    ...overrides,
  };
}

const anonymous = () => viewer({ isActiveMember: false });
const manager = () => viewer({ canManage: true });

describe('ClubReadingViewAssembler', () => {
  let works: FakeWorkSummariesQuery;
  let editions: FakeWorkEditionsQuery;
  let documents: FakeDocumentInfoQuery;
  let accounts: FakeAccountDirectoryQuery;
  let assembler: ClubReadingViewAssembler;
  let reading: ClubReading;

  beforeEach(() => {
    works = new FakeWorkSummariesQuery();
    works.add({
      workId: WORK_ID,
      title: WORK_TITLE,
      authors: ['Machado de Assis'],
      unreviewed: false,
      defaultEdition: { editionId: OTHER_EDITION_ID, coverUrl: 'https://covers.test/default.jpg' },
    });
    editions = new FakeWorkEditionsQuery();
    editions.setWork(WORK_ID, [
      { ...anEdition({ isDefault: false }), coverUrl: 'https://covers.test/chosen.jpg' },
      anEdition({ editionId: OTHER_EDITION_ID }),
    ]);
    documents = new FakeDocumentInfoQuery();
    documents.add({ mediaId: STAGE_3_FILE, mimeType: 'application/pdf', byteSize: 2048 });
    documents.add({ mediaId: WHOLE_FILE, mimeType: 'application/pdf', byteSize: 4096 });
    accounts = new FakeAccountDirectoryQuery();
    accounts.add(OWNER_ID, 'Ana Dona');
    assembler = new ClubReadingViewAssembler(works, editions, documents, accounts);
    // Stages start on 2026-12-01, 2026-12-09 and 2026-12-21 (the day after each previous discussion).
    reading = withFile(
      withFile(
        aReadingOn(aPublishedClub(), {
          slug: 'memorias',
          startsOn: '2026-12-01',
          discussions: ['2026-12-08', '2026-12-20', '2027-01-10'],
        }),
        STAGE_3_FILE,
        2,
      ),
      WHOLE_FILE,
      null,
    );
  });

  const view = async (who: ClubReadingViewer, now: Date, from: ClubReading = reading) => {
    const result = await assembler.view(toReadingRecord(from), who, now);
    expect(result.errors).toBeUndefined();
    return result.instance;
  };

  test('each stage carries its club-zone start, comments opening on that day, and its discussion', async () => {
    const page = await view(viewer(), DAY_BEFORE_STAGE_3);

    expect(page.stages.map((stage) => stage.startsOn)).toEqual(['2026-12-01', '2026-12-09', '2026-12-21']);
    expect(page.stages.map((stage) => stage.commentsOpenOn)).toEqual(['2026-12-01', '2026-12-09', '2026-12-21']);
    expect(page.stages[1]).toMatchObject({
      position: 2,
      discussionAt: at('2026-12-20', '19:30').toISOString(),
      discussionLocal: { date: '2026-12-20', time: '19:30' },
      status: ClubReadingStageStatus.Current,
    });
    expect(page).toMatchObject({
      state: ClubReadingState.InProgress,
      startsOn: '2026-12-01',
      endsOn: '2027-01-10',
      timeZone: ZONE,
      meetingCadence: 'monthly',
      clubSlug: 'clube-do-livro',
      currentStagePosition: 2,
      nextDiscussionAt: at('2026-12-20', '19:30').toISOString(),
      concludedAt: null,
      updatedAt: reading.updatedAt.toISOString(),
    });
  });

  test("the book shows the chosen edition's cover, else the default edition's", async () => {
    expect((await view(viewer(), DAY_BEFORE_STAGE_3)).book).toEqual({
      workId: WORK_ID,
      editionId: EDITION_ID,
      title: WORK_TITLE,
      authors: ['Machado de Assis'],
      coverUrl: 'https://covers.test/chosen.jpg',
      totalPages: 368,
    });

    editions.setWork(WORK_ID, [anEdition({ isDefault: false }), anEdition({ editionId: OTHER_EDITION_ID })]);
    expect((await view(viewer(), DAY_BEFORE_STAGE_3)).book.coverUrl).toBe('https://covers.test/default.jpg');
  });

  test('a visitor who is not an active member sees no materials at all', async () => {
    const page = await view(anonymous(), DAY_BEFORE_STAGE_3);

    expect(page.wholeReadingMaterials).toBeNull();
    expect(page.stages.map((stage) => [stage.materials, stage.materialCount])).toEqual([
      [null, 0],
      [null, 0],
      [null, 0],
    ]);
    expect(page.stages).toHaveLength(3);
    expect(documents.calls).toEqual([]);
  });

  test("a member does not see a stage's material before the stage starts", async () => {
    const page = await view(viewer(), DAY_BEFORE_STAGE_3);

    expect(page.stages[2]).toMatchObject({ materials: [], materialCount: 0 });
    expect(page.wholeReadingMaterials).toHaveLength(1);
  });

  test("a member sees a stage's material on the day the stage starts", async () => {
    const page = await view(viewer(), STAGE_3_START);

    expect(page.stages[2]!.materialCount).toBe(1);
    expect(page.stages[2]!.materials).toEqual([expect.objectContaining({ availableOn: null })]);
  });

  test('a manager sees an upcoming stage material with the day it opens to members', async () => {
    const page = await view(manager(), DAY_BEFORE_STAGE_3);

    expect(page.stages[2]!.materialCount).toBe(1);
    expect(page.stages[2]!.materials).toEqual([expect.objectContaining({ availableOn: '2026-12-21' })]);
    expect(page.wholeReadingMaterials).toEqual([expect.objectContaining({ availableOn: null })]);
  });

  test("a file material carries its type, size and the adder's name", async () => {
    const page = await view(viewer(), DAY_BEFORE_STAGE_3);
    const material = reading.materials.find((candidate) => candidate.mediaId === WHOLE_FILE)!;

    expect(page.wholeReadingMaterials).toEqual([
      {
        id: material.id,
        kind: 'file',
        title: material.title,
        description: null,
        url: null,
        file: { mimeType: 'application/pdf', byteSize: 4096 },
        videoRole: null,
        video: null,
        addedBy: { id: OWNER_ID, name: 'Ana Dona' },
        availableOn: null,
        createdAt: material.createdAt!.toISOString(),
      },
    ]);
  });

  test('a link added by an account missing from the directory shows no name', async () => {
    const added = reading.addMaterial(
      {
        stageId: null,
        kind: ClubReadingMaterialKind.Link,
        title: 'Resenha',
        url: 'https://example.com/resenha',
        mediaId: null,
        addedBy: STRANGER_ID,
      },
      at('2026-12-02', '10:00'),
    );
    const page = await view(viewer(), DAY_BEFORE_STAGE_3, added.instance.reading);

    expect(page.wholeReadingMaterials![1]).toMatchObject({
      kind: 'link',
      url: 'https://example.com/resenha',
      file: null,
      addedBy: { id: STRANGER_ID, name: null },
    });
  });

  test('a video material exposes kind video, videoRole and parsed EmbeddedVideoViewDTO', async () => {
    const added = reading.addMaterial(
      {
        stageId: null,
        kind: ClubReadingMaterialKind.Video,
        videoRole: ClubReadingVideoRole.Recording,
        title: 'Gravação do encontro',
        url: 'https://youtu.be/dQw4w9WgXcQ',
        mediaId: null,
        addedBy: OWNER_ID,
      },
      at('2026-12-02', '10:00'),
    );
    const page = await view(viewer(), DAY_BEFORE_STAGE_3, added.instance.reading);

    expect(page.wholeReadingMaterials![1]).toMatchObject({
      kind: 'video',
      videoRole: 'recording',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      file: null,
      video: {
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        provider: 'youtube',
        videoId: 'dQw4w9WgXcQ',
        embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
        watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      },
    });
  });

  test('a concluded reading has every stage discussed and no current stage', async () => {
    const concluded = reading.conclude(at('2026-12-10', '10:00')).instance;
    const page = await view(manager(), DAY_BEFORE_STAGE_3, concluded);

    expect(page.state).toBe(ClubReadingState.Concluded);
    expect(page.stages.map((stage) => stage.status)).toEqual([
      ClubReadingStageStatus.Discussed,
      ClubReadingStageStatus.Discussed,
      ClubReadingStageStatus.Discussed,
    ]);
    expect(page).toMatchObject({
      currentStagePosition: null,
      nextDiscussionAt: null,
      concludedAt: at('2026-12-10', '10:00').toISOString(),
    });
  });

  test("a concluded reading opens every stage's materials to a member, with no opening day", async () => {
    const concluded = reading.conclude(at('2026-12-10', '10:00')).instance;
    const page = await view(viewer(), DAY_BEFORE_STAGE_3, concluded);

    expect(page.stages[2]!.materialCount).toBe(1);
    expect(page.stages[2]!.materials).toEqual([expect.objectContaining({ availableOn: null })]);
  });

  test('late on the eve of a stage (club zone, already the next day in UTC) its material stays hidden', async () => {
    const page = await view(viewer(), at('2026-12-20', '23:30'));
    expect(page.stages[2]).toMatchObject({ materials: [], materialCount: 0 });
  });

  test('a work the catalog no longer has fails CLUB_READING_BOOK_NOT_FOUND', async () => {
    works.works.clear();
    const result = await assembler.view(toReadingRecord(reading), viewer(), DAY_BEFORE_STAGE_3);
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_BOOK_NOT_FOUND]);
  });

  test('a file whose media is no longer stored shows no file details', async () => {
    documents.documents.delete(WHOLE_FILE);
    const page = await view(viewer(), DAY_BEFORE_STAGE_3);
    expect(page.wholeReadingMaterials).toEqual([expect.objectContaining({ kind: 'file', file: null })]);
  });

  test('a scheduled reading: next discussion is stage 1, a manager may change the book and remove it', async () => {
    const before = at('2026-11-20', '12:00');
    const page = await view(manager(), before);

    expect(page).toMatchObject({
      state: ClubReadingState.Scheduled,
      currentStagePosition: null,
      nextDiscussionAt: at('2026-12-08', '19:30').toISOString(),
      canManage: true,
      canChangeBook: true,
      canRemove: true,
    });
    expect(await view(viewer(), before)).toMatchObject({ canManage: false, canChangeBook: false, canRemove: false });
  });

  test('a reading concluded before any discussion cannot be removed', async () => {
    const before = at('2026-11-20', '12:00');
    const concluded = reading.conclude(before).instance;
    expect(await view(manager(), before, concluded)).toMatchObject({ canManage: true, canRemove: false });
  });

  test('once a discussion happened a manager may neither change the book nor remove the reading', async () => {
    expect(await view(manager(), DAY_BEFORE_STAGE_3)).toMatchObject({ canChangeBook: false, canRemove: false });
  });

  test('a reading past its last discussion awaits conclusion with no next discussion', async () => {
    const page = await view(viewer(), at('2027-01-11', '12:00'));
    expect(page).toMatchObject({
      state: ClubReadingState.AwaitingConclusion,
      currentStagePosition: null,
      nextDiscussionAt: null,
    });
  });

  test('a catalog failure fails the view', async () => {
    works.failWith = 'CATALOG_DOWN';
    const result = await assembler.view(toReadingRecord(reading), viewer(), DAY_BEFORE_STAGE_3);
    expect(result.errors).toEqual(['CATALOG_DOWN']);
  });

  test('summaries order by next discussion, a scheduled reading by its stage 1, an awaiting one last', async () => {
    const club = aPublishedClub();
    const records = [
      aReadingOn(club, { slug: 'aguardando', startsOn: '2026-11-01', discussions: ['2026-11-15', '2026-12-01'] }),
      aReadingOn(club, { slug: 'dia-20', startsOn: '2026-12-01', discussions: ['2026-12-10', '2026-12-20'] }),
      aReadingOn(club, { slug: 'agendada', startsOn: '2026-12-16', discussions: ['2026-12-19', '2027-01-05'] }),
      aReadingOn(club, { slug: 'dia-18', startsOn: '2026-12-01', discussions: ['2026-12-18'] }),
    ].map(toReadingRecord);

    const result = await assembler.summaries(records, ZONE, DAY_BEFORE_STAGE_3);

    expect(result.errors).toBeUndefined();
    expect(result.instance.map((summary) => [summary.slug, summary.state, summary.currentStage.position])).toEqual([
      ['dia-18', ClubReadingState.InProgress, 1],
      ['agendada', ClubReadingState.Scheduled, 1],
      ['dia-20', ClubReadingState.InProgress, 2],
      ['aguardando', ClubReadingState.AwaitingConclusion, 2],
    ]);
    expect(result.instance[2]).toEqual({
      slug: 'dia-20',
      state: ClubReadingState.InProgress,
      book: expect.objectContaining({ title: WORK_TITLE, coverUrl: 'https://covers.test/chosen.jpg' }),
      stageCount: 2,
      currentStage: { position: 2, pageFrom: 21, pageTo: 40, chapterFrom: null, chapterTo: null },
      nextDiscussionAt: at('2026-12-20', '19:30').toISOString(),
      startsOn: '2026-12-01',
    });
    expect(result.instance[3]!.nextDiscussionAt).toBeNull();
    expect(works.calls).toEqual([[WORK_ID]]);
  });

  test('summaries of no reading ask the catalog nothing', async () => {
    const result = await assembler.summaries([], ZONE, DAY_BEFORE_STAGE_3);
    expect(result.instance).toEqual([]);
    expect(works.calls).toEqual([]);
  });
});
