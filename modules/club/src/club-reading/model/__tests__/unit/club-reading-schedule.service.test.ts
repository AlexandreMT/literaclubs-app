import { Id, TimeZone } from '@literaclubs/shared';
import {
  ClubReading,
  ClubReadingSchedule,
  ClubReadingStageStatus,
  ClubReadingState,
  ClubErrors,
  type ScheduleOutcome,
  type StageInput,
} from '../../../../index';

const ZONE = 'America/Sao_Paulo';
const NOW = new Date('2026-11-01T12:00:00Z');

function at(date: string, time: string): Date {
  return TimeZone.create(ZONE).instantOf(date, time).instance;
}

function stage(pageFrom: number, pageTo: number, discussionAt: Date, chapters?: [number, number]): StageInput {
  return {
    pageFrom,
    pageTo,
    chapterFrom: chapters ? chapters[0] : null,
    chapterTo: chapters ? chapters[1] : null,
    discussionAt,
  };
}

function check(
  stages: StageInput[],
  changedPosition: number,
  totalPages: number | null = 368,
  startsOn = '2026-11-22',
) {
  return ClubReadingSchedule.check(stages, { startsOn, totalPages, timeZone: ZONE, changedPosition });
}

function readingOf(outcome: { isFailure: boolean; instance: ScheduleOutcome }): ClubReading {
  expect(outcome.isFailure).toBe(false);
  if (outcome.instance.kind !== 'ok') {
    throw new Error(`unexpected violation ${JSON.stringify(outcome.instance.violation)}`);
  }
  return outcome.instance.reading;
}

function startReading(firstStage: StageInput, startsOn = '2026-11-22'): ClubReading {
  return readingOf(
    ClubReading.start({
      clubId: Id.createUUID(),
      slug: 'memorias-postumas',
      workId: Id.createUUID(),
      editionId: null,
      totalPages: 368,
      startsOn,
      firstStage,
      createdBy: Id.createUUID(),
      timeZone: ZONE,
      now: NOW,
    }),
  );
}

describe('ClubReadingSchedule.check: pages', () => {
  const s1 = stage(1, 148, at('2026-12-20', '19:30'));

  test.each([
    [0, 10],
    [20, 10],
    [1.5, 10],
  ])('pages %d–%d fail PAGES_INVALID', (pageFrom, pageTo) => {
    expect(check([stage(pageFrom, pageTo, at('2026-12-20', '19:30'))], 1)).toEqual({
      code: ClubErrors.CLUB_READING_PAGES_INVALID,
      details: { stage: 1 },
    });
  });

  test('a page past the end of the book fails PAGE_BEYOND_END', () => {
    expect(check([stage(1, 400, at('2026-12-20', '19:30'))], 1)).toEqual({
      code: ClubErrors.CLUB_READING_PAGE_BEYOND_END,
      details: { stage: 1, totalPages: 368 },
    });
  });

  test('without a known total the range is unbounded', () => {
    expect(check([stage(1, 4000, at('2026-12-20', '19:30'))], 1, null)).toBeNull();
  });

  test('a stage starting inside the previous one fails STAGE_OVERLAP', () => {
    const stages = [
      stage(1, 99, at('2026-12-20', '19:30')),
      stage(100, 148, at('2027-01-03', '19:30')),
      stage(140, 300, at('2027-01-17', '19:30')),
    ];
    expect(check(stages, 3)).toEqual({
      code: ClubErrors.CLUB_READING_STAGE_OVERLAP,
      details: { stage: 3, previousStage: 2, previousPageTo: 148 },
    });
  });

  test('a stage reaching into the next one fails STAGE_OVERLAP_NEXT', () => {
    const stages = [
      stage(1, 99, at('2026-12-20', '19:30')),
      stage(100, 160, at('2027-01-03', '19:30')),
      stage(149, 250, at('2027-01-17', '19:30')),
    ];
    expect(check(stages, 2)).toEqual({
      code: ClubErrors.CLUB_READING_STAGE_OVERLAP_NEXT,
      details: { stage: 2, nextStage: 3, nextPageFrom: 149 },
    });
  });

  test('a gap between stages is accepted', () => {
    expect(check([s1, stage(160, 200, at('2027-01-03', '19:30'))], 2)).toBeNull();
  });
});

describe('ClubReadingSchedule.check: chapters', () => {
  test('only one chapter bound fails CHAPTERS_INVALID', () => {
    const input = { ...stage(1, 148, at('2026-12-20', '19:30')), chapterFrom: 41, chapterTo: null };
    expect(check([input], 1)).toEqual({ code: ClubErrors.CLUB_READING_CHAPTERS_INVALID, details: { stage: 1 } });
  });

  test('chapters in reverse order fail CHAPTERS_INVALID', () => {
    expect(check([stage(1, 148, at('2026-12-20', '19:30'), [10, 5])], 1)).toEqual({
      code: ClubErrors.CLUB_READING_CHAPTERS_INVALID,
      details: { stage: 1 },
    });
  });

  test('chapters overlapping the nearest earlier stage with chapters fail CHAPTER_OVERLAP', () => {
    const stages = [
      stage(1, 148, at('2026-12-20', '19:30'), [1, 45]),
      stage(149, 250, at('2027-01-03', '19:30')),
      stage(251, 368, at('2027-01-17', '19:30'), [41, 80]),
    ];
    expect(check(stages, 3)).toEqual({
      code: ClubErrors.CLUB_READING_CHAPTER_OVERLAP,
      details: { stage: 3, otherStage: 1 },
    });
  });

  test('chapters overlapping the nearest later stage with chapters fail CHAPTER_OVERLAP', () => {
    const stages = [
      stage(1, 148, at('2026-12-20', '19:30'), [1, 50]),
      stage(149, 250, at('2027-01-03', '19:30')),
      stage(251, 368, at('2027-01-17', '19:30'), [41, 80]),
    ];
    expect(check(stages, 1)).toEqual({
      code: ClubErrors.CLUB_READING_CHAPTER_OVERLAP,
      details: { stage: 1, otherStage: 3 },
    });
  });
});

describe('ClubReadingSchedule.check: discussions', () => {
  test('stage 1 discussed before the reading starts fails with the start as neighbour', () => {
    expect(check([stage(1, 148, at('2026-11-21', '19:30'))], 1)).toEqual({
      code: ClubErrors.CLUB_READING_DISCUSSION_OUT_OF_ORDER,
      details: { stage: 1, neighborStage: null, neighborDate: '2026-11-22', mustBe: 'onOrAfter' },
    });
  });

  test('stage 1 discussed on the start day is accepted', () => {
    expect(check([stage(1, 148, at('2026-11-22', '19:30'))], 1)).toBeNull();
  });

  test('two stages on the same day fail even at different times', () => {
    const stages = [stage(1, 148, at('2026-12-20', '18:00')), stage(149, 250, at('2026-12-20', '21:00'))];
    expect(check(stages, 2)).toEqual({
      code: ClubErrors.CLUB_READING_DISCUSSION_OUT_OF_ORDER,
      details: { stage: 2, neighborStage: 1, neighborDate: '2026-12-20', mustBe: 'after' },
    });
  });

  test('moving stage 2 past the day of stage 3 fails with mustBe before', () => {
    const stages = [
      stage(1, 148, at('2026-12-20', '19:30')),
      stage(149, 250, at('2027-01-20', '19:30')),
      stage(251, 368, at('2027-01-17', '19:30')),
    ];
    expect(check(stages, 2)).toEqual({
      code: ClubErrors.CLUB_READING_DISCUSSION_OUT_OF_ORDER,
      details: { stage: 2, neighborStage: 3, neighborDate: '2027-01-17', mustBe: 'before' },
    });
  });

  test('the club zone decides the day: 22:30 local and 08:00 local the next day are different days', () => {
    const stages = [stage(1, 148, at('2026-12-20', '22:30')), stage(149, 250, at('2026-12-21', '08:00'))];
    expect(check(stages, 2)).toBeNull();
  });
});

describe('ClubReadingSchedule day boundaries', () => {
  function twoStageReading(): ClubReading {
    const first = stage(1, 148, at('2026-12-20', '22:30'));
    expect(first.discussionAt.toISOString()).toBe('2026-12-21T01:30:00.000Z');
    const reading = startReading(first);
    return readingOf(reading.addStage(stage(149, 250, at('2027-01-03', '19:30')), ZONE, NOW));
  }

  test('the next stage starts the local day after a late discussion', () => {
    expect(ClubReadingSchedule.stageStarts(twoStageReading(), ZONE)).toEqual(['2026-11-22', '2026-12-21']);
  });

  test('the current stage switches at local midnight, not at UTC midnight', () => {
    const reading = twoStageReading();
    const zone = TimeZone.create(ZONE);
    const beforeMidnight = zone.localDateOf(new Date('2026-12-21T02:59:00Z'));
    const atMidnight = zone.localDateOf(new Date('2026-12-21T03:00:00Z'));
    expect(beforeMidnight).toBe('2026-12-20');
    expect(ClubReadingSchedule.currentStagePosition(reading, beforeMidnight, ZONE)).toBe(1);
    expect(ClubReadingSchedule.stageStatus(reading, 1, beforeMidnight, ZONE)).toBe(ClubReadingStageStatus.Current);
    expect(atMidnight).toBe('2026-12-21');
    expect(ClubReadingSchedule.currentStagePosition(reading, atMidnight, ZONE)).toBe(2);
    expect(ClubReadingSchedule.stageStatus(reading, 1, atMidnight, ZONE)).toBe(ClubReadingStageStatus.Discussed);
    expect(ClubReadingSchedule.stageStatus(reading, 2, atMidnight, ZONE)).toBe(ClubReadingStageStatus.Current);
  });
});

describe('ClubReadingSchedule.state', () => {
  function reading(): ClubReading {
    const started = startReading(stage(1, 148, at('2026-12-20', '19:30')));
    return readingOf(started.addStage(stage(149, 250, at('2027-01-03', '19:30')), ZONE, NOW));
  }

  test('scheduled the day before the start, with no current stage and every stage upcoming', () => {
    const subject = reading();
    expect(ClubReadingSchedule.state(subject, '2026-11-21', ZONE)).toBe(ClubReadingState.Scheduled);
    expect(ClubReadingSchedule.currentStagePosition(subject, '2026-11-21', ZONE)).toBeNull();
    expect(ClubReadingSchedule.stageStatus(subject, 1, '2026-11-21', ZONE)).toBe(ClubReadingStageStatus.Upcoming);
  });

  test('in progress on the start day, stage 1 current and stage 2 upcoming', () => {
    const subject = reading();
    expect(ClubReadingSchedule.state(subject, '2026-11-22', ZONE)).toBe(ClubReadingState.InProgress);
    expect(ClubReadingSchedule.stageStatus(subject, 1, '2026-11-22', ZONE)).toBe(ClubReadingStageStatus.Current);
    expect(ClubReadingSchedule.stageStatus(subject, 2, '2026-11-22', ZONE)).toBe(ClubReadingStageStatus.Upcoming);
  });

  test('in progress on the last discussion day, awaiting conclusion the day after', () => {
    const subject = reading();
    expect(ClubReadingSchedule.state(subject, '2027-01-03', ZONE)).toBe(ClubReadingState.InProgress);
    expect(ClubReadingSchedule.state(subject, '2027-01-04', ZONE)).toBe(ClubReadingState.AwaitingConclusion);
    expect(ClubReadingSchedule.currentStagePosition(subject, '2027-01-04', ZONE)).toBeNull();
    expect(ClubReadingSchedule.stageStatus(subject, 2, '2027-01-04', ZONE)).toBe(ClubReadingStageStatus.Discussed);
  });

  test('concluded after conclude: no current stage, every stage discussed', () => {
    const concluded = reading().conclude(new Date('2026-12-01T12:00:00Z'));
    expect(concluded.isFailure).toBe(false);
    const subject = concluded.instance;
    expect(ClubReadingSchedule.state(subject, '2026-12-01', ZONE)).toBe(ClubReadingState.Concluded);
    expect(ClubReadingSchedule.currentStagePosition(subject, '2026-12-01', ZONE)).toBeNull();
    expect(ClubReadingSchedule.stageStatus(subject, 2, '2026-12-01', ZONE)).toBe(ClubReadingStageStatus.Discussed);
  });

  test('hasHistory once a discussion instant has passed', () => {
    const subject = reading();
    const firstDiscussion = at('2026-12-20', '19:30');
    expect(ClubReadingSchedule.hasHistory(subject, new Date(firstDiscussion.getTime() - 1))).toBe(false);
    expect(ClubReadingSchedule.hasHistory(subject, firstDiscussion)).toBe(true);
  });
});
