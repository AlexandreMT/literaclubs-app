import { Id, TimeZone } from '@literaclubs/shared';
import { ClubErrors, ClubReading, type ScheduleOutcome, type StageInput } from '../../../../index';

const ZONE = 'America/Sao_Paulo';
const NOW = new Date('2026-11-01T12:00:00Z');
const LATER = new Date('2026-11-02T12:00:00Z');

function at(date: string, time: string): Date {
  return TimeZone.create(ZONE).instantOf(date, time).instance;
}

function stage(pageFrom: number, pageTo: number, discussionAt: Date): StageInput {
  return { pageFrom, pageTo, chapterFrom: null, chapterTo: null, discussionAt };
}

function readingOf(outcome: { isFailure: boolean; instance: ScheduleOutcome }): ClubReading {
  expect(outcome.isFailure).toBe(false);
  if (outcome.instance.kind !== 'ok') {
    throw new Error(`unexpected violation ${JSON.stringify(outcome.instance.violation)}`);
  }
  return outcome.instance.reading;
}

function violationOf(outcome: { isFailure: boolean; instance: ScheduleOutcome }) {
  expect(outcome.isFailure).toBe(false);
  expect(outcome.instance.kind).toBe('violation');
  return outcome.instance.kind === 'violation' ? outcome.instance.violation : null;
}

function stageAt(reading: ClubReading, index: number) {
  const found = reading.stages[index];
  if (!found) {
    throw new Error(`no stage at index ${index}`);
  }
  return found;
}

function startInput(overrides: Partial<Parameters<typeof ClubReading.start>[0]> = {}) {
  return {
    clubId: Id.createUUID(),
    slug: 'memorias-postumas',
    workId: Id.createUUID(),
    editionId: null,
    totalPages: 368,
    startsOn: '2026-11-22',
    firstStage: stage(1, 148, at('2026-12-20', '19:30')),
    createdBy: Id.createUUID(),
    timeZone: ZONE,
    now: NOW,
    ...overrides,
  };
}

function threeStages(): ClubReading {
  const first = readingOf(ClubReading.start(startInput()));
  const second = readingOf(first.addStage(stage(149, 250, at('2027-01-03', '19:30')), ZONE, NOW));
  return readingOf(second.addStage(stage(251, 368, at('2027-01-17', '19:30')), ZONE, NOW));
}

describe('ClubReading.start', () => {
  test('creates the reading with its first stage at position 1 and no materials', () => {
    const reading = readingOf(ClubReading.start(startInput()));
    expect(reading.stages).toHaveLength(1);
    expect(stageAt(reading, 0)).toMatchObject({ position: 1, pageFrom: 1, pageTo: 148 });
    expect(reading.props.materials).toEqual([]);
    expect(reading.props.concludedAt).toBeNull();
    expect(reading.props.startsOn).toBe('2026-11-22');
    expect(reading.createdAt).toEqual(NOW);
  });

  test('a first stage breaking a schedule rule is a violation', () => {
    expect(
      violationOf(ClubReading.start(startInput({ firstStage: stage(1, 400, at('2026-12-20', '19:30')) }))),
    ).toEqual({
      code: ClubErrors.CLUB_READING_PAGE_BEYOND_END,
      details: { stage: 1, totalPages: 368 },
    });
  });

  test('an invalid start date fails STARTS_ON_INVALID', () => {
    const result = ClubReading.start(startInput({ startsOn: '2026-02-30' }));
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_STARTS_ON_INVALID]);
  });

  test('an invalid discussion instant fails DISCUSSION_INVALID', () => {
    const result = ClubReading.start(startInput({ firstStage: stage(1, 148, new Date('nope')) }));
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_DISCUSSION_INVALID]);
  });
});

describe('ClubReading.tryCreate', () => {
  test('rejects positions with a gap', () => {
    const props = threeStages().props;
    const result = ClubReading.tryCreate({
      ...props,
      stages: props.stages.map((item) => (item.position === 3 ? { ...item, position: 4 } : item)),
    });
    expect(result.isFailure).toBe(true);
  });

  test('rejects a reading without stages', () => {
    expect(ClubReading.tryCreate({ ...threeStages().props, stages: [] }).isFailure).toBe(true);
  });
});

describe('ClubReading.addStage and updateStage', () => {
  test('a new stage is appended at the end', () => {
    expect(threeStages().stages.map((item) => item.position)).toEqual([1, 2, 3]);
  });

  test('a new stage overlapping the last one is a violation', () => {
    const reading = readingOf(ClubReading.start(startInput()));
    expect(violationOf(reading.addStage(stage(140, 250, at('2027-01-03', '19:30')), ZONE, LATER))).toEqual({
      code: ClubErrors.CLUB_READING_STAGE_OVERLAP,
      details: { stage: 2, previousStage: 1, previousPageTo: 148 },
    });
  });

  test('editing stage 2 into stage 3 is a violation', () => {
    const reading = threeStages();
    const stage2 = stageAt(reading, 1);
    expect(violationOf(reading.updateStage(stage2.id!, stage(149, 260, stage2.discussionAt), ZONE, LATER))).toEqual({
      code: ClubErrors.CLUB_READING_STAGE_OVERLAP_NEXT,
      details: { stage: 2, nextStage: 3, nextPageFrom: 251 },
    });
  });

  test('editing a stage keeps its id and position and bumps updatedAt', () => {
    const reading = threeStages();
    const stage2 = stageAt(reading, 1);
    const updated = readingOf(reading.updateStage(stage2.id!, stage(160, 240, stage2.discussionAt), ZONE, LATER));
    expect(stageAt(updated, 1)).toMatchObject({ id: stage2.id, position: 2, pageFrom: 160, pageTo: 240 });
    expect(updated.updatedAt).toEqual(LATER);
  });

  test('stage 1 may move the start date', () => {
    const reading = threeStages();
    const stage1 = stageAt(reading, 0);
    const updated = readingOf(
      reading.updateStage(stage1.id!, stage(1, 148, stage1.discussionAt), ZONE, LATER, '2026-11-29'),
    );
    expect(updated.props.startsOn).toBe('2026-11-29');
  });

  test('a start date moved past the first discussion is a violation', () => {
    const reading = threeStages();
    const stage1 = stageAt(reading, 0);
    expect(
      violationOf(reading.updateStage(stage1.id!, stage(1, 148, stage1.discussionAt), ZONE, LATER, '2026-12-21')),
    ).toEqual({
      code: ClubErrors.CLUB_READING_DISCUSSION_OUT_OF_ORDER,
      details: { stage: 1, neighborStage: null, neighborDate: '2026-12-21', mustBe: 'onOrAfter' },
    });
  });

  test('a start date sent with another stage fails STARTS_ON_INVALID', () => {
    const reading = threeStages();
    const stage2 = stageAt(reading, 1);
    const result = reading.updateStage(stage2.id!, stage(149, 250, stage2.discussionAt), ZONE, LATER, '2026-11-29');
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_STARTS_ON_INVALID]);
  });

  test('an unknown stage fails STAGE_NOT_FOUND', () => {
    const result = threeStages().updateStage(Id.createUUID(), stage(1, 148, at('2026-12-20', '19:30')), ZONE, LATER);
    expect(result.errors).toEqual([ClubErrors.CLUB_READING_STAGE_NOT_FOUND]);
  });
});

describe('ClubReading.removeStage', () => {
  test('removing stage 2 of 3 renumbers the old stage 3 to position 2', () => {
    const reading = threeStages();
    const stage2 = stageAt(reading, 1);
    const stage3 = stageAt(reading, 2);
    const result = reading.removeStage(stage2.id!, LATER);
    expect(result.isFailure).toBe(false);
    const { reading: updated, removedMaterials } = result.instance;
    expect(updated.stages.map((item) => [item.id, item.position])).toEqual([
      [stageAt(reading, 0).id, 1],
      [stage3.id, 2],
    ]);
    expect(removedMaterials).toEqual([]);
    expect(updated.updatedAt).toEqual(LATER);
  });

  test('removing the only stage fails LAST_STAGE', () => {
    const reading = readingOf(ClubReading.start(startInput()));
    expect(reading.removeStage(stageAt(reading, 0).id!, LATER).errors).toEqual([ClubErrors.CLUB_READING_LAST_STAGE]);
  });

  test('an unknown stage fails STAGE_NOT_FOUND', () => {
    expect(threeStages().removeStage(Id.createUUID(), LATER).errors).toEqual([ClubErrors.CLUB_READING_STAGE_NOT_FOUND]);
  });
});

describe('ClubReading.changeBook', () => {
  const book = { workId: Id.createUUID(), editionId: Id.createUUID(), totalPages: 500 };

  test('on the start day fails NOT_SCHEDULED', () => {
    expect(threeStages().changeBook(book, '2026-11-22', LATER).errors).toEqual([ClubErrors.CLUB_READING_NOT_SCHEDULED]);
  });

  test('before the start, a stage past the new total pages is a violation', () => {
    const reading = readingOf(ClubReading.start(startInput()));
    expect(violationOf(reading.changeBook({ ...book, totalPages: 120 }, '2026-11-21', LATER))).toEqual({
      code: ClubErrors.CLUB_READING_PAGE_BEYOND_END,
      details: { stage: 1, totalPages: 120 },
    });
  });

  test('before the start, the book is swapped', () => {
    const updated = readingOf(threeStages().changeBook(book, '2026-11-21', LATER));
    expect(updated.props).toMatchObject({ workId: book.workId, editionId: book.editionId, totalPages: 500 });
  });
});

describe('ClubReading.conclude', () => {
  test('sets concludedAt; a second time fails CONCLUDED', () => {
    const concluded = threeStages().conclude(LATER);
    expect(concluded.instance.props.concludedAt).toEqual(LATER);
    expect(concluded.instance.conclude(LATER).errors).toEqual([ClubErrors.CLUB_READING_CONCLUDED]);
  });

  test('every command on a concluded reading fails CONCLUDED', () => {
    const concluded = threeStages().conclude(LATER).instance;
    const stage2 = stageAt(concluded, 1);
    const expected = [ClubErrors.CLUB_READING_CONCLUDED];
    expect(concluded.addStage(stage(369, 370, at('2027-02-01', '19:30')), ZONE, LATER).errors).toEqual(expected);
    expect(concluded.updateStage(stage2.id!, stage(149, 250, stage2.discussionAt), ZONE, LATER).errors).toEqual(
      expected,
    );
    expect(concluded.removeStage(stage2.id!, LATER).errors).toEqual(expected);
    expect(
      concluded.changeBook({ workId: Id.createUUID(), editionId: null, totalPages: null }, '2026-11-01', LATER).errors,
    ).toEqual(expected);
    expect(concluded.remove(LATER).errors).toEqual(expected);
  });
});

describe('ClubReading.remove', () => {
  test('with a discussion one minute ago fails HAS_HISTORY', () => {
    const reading = threeStages();
    const oneMinuteAfter = new Date(stageAt(reading, 0).discussionAt.getTime() + 60_000);
    expect(reading.remove(oneMinuteAfter).errors).toEqual([ClubErrors.CLUB_READING_HAS_HISTORY]);
  });

  test('before any discussion sets deletedAt', () => {
    const removed = threeStages().remove(LATER);
    expect(removed.isFailure).toBe(false);
    expect(removed.instance.deletedAt).toEqual(LATER);
  });
});
