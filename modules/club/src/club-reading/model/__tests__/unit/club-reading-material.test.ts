import { Id, TimeZone } from '@literaclubs/shared';
import {
  CLUB_READING_MATERIAL_LIMIT,
  ClubErrors,
  ClubReading,
  ClubReadingMaterialKind,
  ClubReadingSchedule,
  ClubReadingVideoRole,
  type MaterialDraft,
  type ScheduleOutcome,
  type StageInput,
} from '../../../../index';

const ZONE = 'America/Sao_Paulo';
const NOW = new Date('2026-11-01T12:00:00Z');
const LATER = new Date('2026-11-02T12:00:00Z');
const USER = Id.createUUID();

function at(date: string, time: string): Date {
  return TimeZone.create(ZONE).instantOf(date, time).instance;
}

function stage(pageFrom: number, pageTo: number, discussionAt: Date): StageInput {
  return { pageFrom, pageTo, chapterFrom: null, chapterTo: null, discussionAt };
}

function readingOf(outcome: { isFailure: boolean; instance: ScheduleOutcome }): ClubReading {
  expect(outcome.isFailure).toBe(false);
  if (outcome.instance.kind !== 'ok') {
    throw new Error('unexpected violation');
  }
  return outcome.instance.reading;
}

function threeStages(): ClubReading {
  const first = readingOf(
    ClubReading.start({
      clubId: Id.createUUID(),
      slug: 'memorias-postumas',
      workId: Id.createUUID(),
      editionId: null,
      totalPages: 368,
      startsOn: '2026-11-22',
      firstStage: stage(1, 148, at('2026-12-20', '19:30')),
      createdBy: USER,
      timeZone: ZONE,
      now: NOW,
    }),
  );
  const second = readingOf(first.addStage(stage(149, 250, at('2027-01-03', '19:30')), ZONE, NOW));
  return readingOf(second.addStage(stage(251, 368, at('2027-01-17', '19:30')), ZONE, NOW));
}

function link(overrides: Partial<MaterialDraft> = {}): MaterialDraft {
  return {
    stageId: null,
    title: 'Resenha',
    kind: ClubReadingMaterialKind.Link,
    url: 'https://example.com/a',
    ...overrides,
  };
}

function added(reading: ClubReading, draft: MaterialDraft & { mediaId?: string | null }) {
  return reading.addMaterial({ mediaId: null, addedBy: USER, ...draft }, NOW);
}

function addedOk(reading: ClubReading, draft: MaterialDraft & { mediaId?: string | null }) {
  const result = added(reading, draft);
  expect(result.isFailure).toBe(false);
  return result.instance;
}

describe('ClubReading materials', () => {
  it('trims the title, stores an empty description as null and normalizes the url', () => {
    const { reading, materialId } = addedOk(threeStages(), link({ title: '  Resenha  ', description: '' }));
    const material = reading.materials.find((candidate) => candidate.id === materialId)!;
    expect(material).toMatchObject({ title: 'Resenha', description: null, stageId: null, addedBy: USER });
  });

  it.each([
    ['  ', ClubErrors.CLUB_READING_MATERIAL_TITLE_REQUIRED],
    ['a'.repeat(121), ClubErrors.CLUB_READING_MATERIAL_TITLE_TOO_LONG],
  ])('refuses the title %j', (title, code) => {
    expect(added(threeStages(), link({ title })).errors).toEqual([code]);
  });

  it('refuses a description over 120 characters and accepts 120', () => {
    expect(added(threeStages(), link({ description: 'a'.repeat(121) })).errors).toEqual([
      ClubErrors.CLUB_READING_MATERIAL_DESCRIPTION_TOO_LONG,
    ]);
    expect(added(threeStages(), link({ description: 'a'.repeat(120) })).isFailure).toBe(false);
  });

  it.each(['ftp://x', 'nota', null])('refuses the link url %j', (url) => {
    expect(added(threeStages(), link({ url })).errors).toEqual([ClubErrors.CLUB_READING_MATERIAL_URL_INVALID]);
  });

  it('refuses a mismatch between kind, url and media', () => {
    const reading = threeStages();
    const kindInvalid = [ClubErrors.CLUB_READING_MATERIAL_KIND_INVALID];
    expect(added(reading, { ...link(), mediaId: Id.createUUID() }).errors).toEqual(kindInvalid);
    expect(
      added(reading, {
        stageId: null,
        title: 'PDF',
        kind: ClubReadingMaterialKind.File,
        url: 'https://example.com/a',
        mediaId: Id.createUUID(),
      }).errors,
    ).toEqual(kindInvalid);
    expect(added(reading, { stageId: null, title: 'PDF', kind: ClubReadingMaterialKind.File }).errors).toEqual(
      kindInvalid,
    );
    expect(added(reading, link({ kind: 'audio' as ClubReadingMaterialKind })).errors).toEqual(kindInvalid);
  });

  it('accepts a file with a media id', () => {
    const reading = addedOk(threeStages(), {
      stageId: null,
      title: 'PDF',
      kind: ClubReadingMaterialKind.File,
      mediaId: Id.createUUID(),
    }).reading;
    expect(reading.materials[0]).toMatchObject({ kind: ClubReadingMaterialKind.File, url: null });
  });

  it.each([ClubReadingVideoRole.Support, ClubReadingVideoRole.Live, ClubReadingVideoRole.Recording])(
    'accepts a video material with videoRole %s and normalizes its url',
    (videoRole) => {
      const { reading, materialId } = addedOk(threeStages(), {
        stageId: null,
        title: 'Encontro gravado',
        kind: ClubReadingMaterialKind.Video,
        url: 'https://youtu.be/dQw4w9WgXcQ?si=abc',
        videoRole,
      });
      expect(reading.materials.find((m) => m.id === materialId)).toMatchObject({
        kind: ClubReadingMaterialKind.Video,
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        mediaId: null,
        videoRole,
      });
    },
  );

  it('rejects a video material without a valid videoRole, with mediaId, or with unsupported url', () => {
    const reading = threeStages();
    expect(
      added(reading, {
        stageId: null,
        title: 'Live',
        kind: ClubReadingMaterialKind.Video,
        url: 'https://youtu.be/dQw4w9WgXcQ',
      }).errors,
    ).toEqual([ClubErrors.CLUB_READING_MATERIAL_VIDEO_ROLE_INVALID]);

    expect(
      added(reading, {
        stageId: null,
        title: 'Live',
        kind: ClubReadingMaterialKind.Video,
        url: 'https://youtu.be/dQw4w9WgXcQ',
        videoRole: 'trailer' as ClubReadingVideoRole,
      }).errors,
    ).toEqual([ClubErrors.CLUB_READING_MATERIAL_VIDEO_ROLE_INVALID]);

    expect(
      added(reading, {
        stageId: null,
        title: 'Live',
        kind: ClubReadingMaterialKind.Video,
        url: 'https://youtu.be/dQw4w9WgXcQ',
        videoRole: ClubReadingVideoRole.Live,
        mediaId: Id.createUUID(),
      }).errors,
    ).toEqual([ClubErrors.CLUB_READING_MATERIAL_KIND_INVALID]);

    expect(
      added(reading, {
        stageId: null,
        title: 'Live',
        kind: ClubReadingMaterialKind.Video,
        url: 'https://example.com/not-supported',
        videoRole: ClubReadingVideoRole.Support,
      }).errors,
    ).toEqual(['VIDEO_PROVIDER_UNSUPPORTED']);

    expect(
      added(reading, {
        stageId: null,
        title: 'Live',
        kind: ClubReadingMaterialKind.Video,
        url: 'not-a-url',
        videoRole: ClubReadingVideoRole.Support,
      }).errors,
    ).toEqual(['INVALID_URL']);

    expect(added(reading, link({ videoRole: ClubReadingVideoRole.Support })).errors).toEqual([
      ClubErrors.CLUB_READING_MATERIAL_KIND_INVALID,
    ]);
  });

  it('refuses an unknown stage', () => {
    expect(added(threeStages(), link({ stageId: Id.createUUID() })).errors).toEqual([
      ClubErrors.CLUB_READING_STAGE_NOT_FOUND,
    ]);
  });

  it('limits each stage and the whole reading separately', () => {
    let reading = threeStages();
    const stageId = reading.stages[0]!.id!;
    for (let count = 0; count < CLUB_READING_MATERIAL_LIMIT; count += 1) {
      reading = addedOk(reading, link({ stageId })).reading;
    }
    const limit = [ClubErrors.CLUB_READING_MATERIAL_LIMIT];
    expect(added(reading, link({ stageId })).errors).toEqual(limit);
    expect(reading.validateMaterial(link({ stageId })).errors).toEqual(limit);
    expect(added(reading, link({ stageId: reading.stages[1]!.id! })).isFailure).toBe(false);
    for (let count = 0; count < CLUB_READING_MATERIAL_LIMIT; count += 1) {
      reading = addedOk(reading, link()).reading;
    }
    expect(added(reading, link()).errors).toEqual(limit);
  });

  it('validateMaterial runs the same checks without the media id', () => {
    const reading = threeStages();
    expect(
      reading.validateMaterial({ stageId: null, title: 'PDF', kind: ClubReadingMaterialKind.File }).isFailure,
    ).toBe(false);
    expect(reading.validateMaterial(link({ title: ' ' })).errors).toEqual([
      ClubErrors.CLUB_READING_MATERIAL_TITLE_REQUIRED,
    ]);
  });

  it('opens a stage material on the stage start and a whole-reading material always', () => {
    const base = threeStages();
    const withStage = addedOk(base, link({ stageId: base.stages[2]!.id! }));
    const withWhole = addedOk(withStage.reading, link());
    expect(withWhole.reading.materialAvailableOn(withStage.materialId, ZONE).instance).toBe(
      ClubReadingSchedule.stageStarts(withWhole.reading, ZONE)[2],
    );
    expect(withWhole.reading.materialAvailableOn(withWhole.materialId, ZONE).instance).toBeNull();
    expect(withWhole.reading.materialAvailableOn(Id.createUUID(), ZONE).errors).toEqual([
      ClubErrors.CLUB_READING_MATERIAL_NOT_FOUND,
    ]);
  });

  it('removes a material and refuses an unknown one', () => {
    const { reading, materialId } = addedOk(threeStages(), link());
    const removal = reading.removeMaterial(materialId, LATER);
    expect(removal.instance.removed.id).toBe(materialId);
    expect(removal.instance.reading.materials).toHaveLength(0);
    expect(reading.removeMaterial(Id.createUUID(), LATER).errors).toEqual([ClubErrors.CLUB_READING_MATERIAL_NOT_FOUND]);
  });

  it('returns the materials of a removed stage and keeps the others', () => {
    const base = threeStages();
    const stageId = base.stages[1]!.id!;
    let reading = addedOk(base, link({ stageId })).reading;
    reading = addedOk(reading, link({ stageId, title: 'Outro' })).reading;
    reading = addedOk(reading, link({ stageId: base.stages[0]!.id! })).reading;
    reading = addedOk(reading, link()).reading;

    const removal = reading.removeStage(stageId, LATER).instance;
    expect(removal.removedMaterials).toHaveLength(2);
    expect(removal.removedMaterials.every((material) => material.stageId === stageId)).toBe(true);
    expect(removal.reading.materials).toHaveLength(2);
  });

  it('refuses to add or remove on a concluded reading', () => {
    const { reading, materialId } = addedOk(threeStages(), link());
    const concluded = reading.conclude(LATER).instance;
    const code = [ClubErrors.CLUB_READING_CONCLUDED];
    expect(added(concluded, link()).errors).toEqual(code);
    expect(concluded.removeMaterial(materialId, LATER).errors).toEqual(code);
  });

  it('rebuilds a stored reading and refuses a broken material', () => {
    const { reading } = addedOk(threeStages(), link());
    expect(ClubReading.tryCreate({ ...reading.props }).isFailure).toBe(false);
    const broken = { ...reading.props.materials[0]!, url: 'ftp://x' };
    expect(ClubReading.tryCreate({ ...reading.props, materials: [broken] }).errors).toEqual([
      ClubErrors.CLUB_READING_MATERIAL_URL_INVALID,
    ]);
    const orphan = { ...reading.props.materials[0]!, stageId: Id.createUUID() };
    expect(ClubReading.tryCreate({ ...reading.props, materials: [orphan] }).isFailure).toBe(true);
  });
});
