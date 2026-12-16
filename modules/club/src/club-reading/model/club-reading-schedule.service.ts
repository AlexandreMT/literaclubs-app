import { DateOnly, TimeZone } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import { ClubReadingStageStatus } from './club-reading-stage-status.enum';
import type { StageInput } from './club-reading-stage.entity';
import { ClubReadingState } from './club-reading-state.enum';
import type { ScheduleViolation } from './schedule-violation.vo';

/** What the calendar reads from a reading; a `ClubReading` is one (kept structural so the entity can call `check`). */
export type ScheduledReading = {
  readonly startsOn: string;
  readonly concludedAt: Date | null;
  readonly stages: readonly StageInput[];
};

export type ScheduleContext = {
  startsOn: string;
  totalPages: number | null;
  timeZone: string;
  /** Position (1-based) of the stage just added or edited; it is checked against its neighbours. */
  changedPosition: number;
};

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function violation(code: string, details: ScheduleViolation['details']): ScheduleViolation {
  return { code, details };
}

/** The schedule rules of a reading and the calendar it implies, all counted in days of the club zone. */
export class ClubReadingSchedule {
  /** The first broken rule for the changed stage, in the order: pages, overlap, chapters, discussion days. */
  static check(stages: StageInput[], context: ScheduleContext): ScheduleViolation | null {
    const position = context.changedPosition;
    const index = position - 1;
    const current = stages[index];
    if (current === undefined) {
      throw new RangeError(`changedPosition ${position} is outside 1..${stages.length}`);
    }
    const previous = stages[index - 1] ?? null;
    const next = stages[index + 1] ?? null;

    return (
      ClubReadingSchedule.checkPages(current, position, context.totalPages) ??
      ClubReadingSchedule.checkOverlap(current, position, previous, next) ??
      ClubReadingSchedule.checkChapters(stages, index, current) ??
      ClubReadingSchedule.checkDiscussion(current, position, previous, next, context)
    );
  }

  /** The local start day of each stage: `startsOn` for stage 1, the day after the previous discussion after. */
  static stageStarts(reading: ScheduledReading, timeZone: string): string[] {
    const days = ClubReadingSchedule.discussionDays(reading, timeZone);
    return reading.stages.map((_, index) =>
      index === 0 ? reading.startsOn : DateOnly.create(days[index - 1]!).addDays(1).value,
    );
  }

  static state(reading: ScheduledReading, today: string, timeZone: string): ClubReadingState {
    if (reading.concludedAt !== null) {
      return ClubReadingState.Concluded;
    }
    if (today < reading.startsOn) {
      return ClubReadingState.Scheduled;
    }
    const days = ClubReadingSchedule.discussionDays(reading, timeZone);
    return today > days[days.length - 1]! ? ClubReadingState.AwaitingConclusion : ClubReadingState.InProgress;
  }

  /** The first stage whose discussion day is today or later, once the reading started and while not concluded. */
  static currentStagePosition(reading: ScheduledReading, today: string, timeZone: string): number | null {
    if (reading.concludedAt !== null || today < reading.startsOn) {
      return null;
    }
    const index = ClubReadingSchedule.discussionDays(reading, timeZone).findIndex((day) => day >= today);
    return index === -1 ? null : index + 1;
  }

  static stageStatus(
    reading: ScheduledReading,
    position: number,
    today: string,
    timeZone: string,
  ): ClubReadingStageStatus {
    if (reading.concludedAt !== null) {
      return ClubReadingStageStatus.Discussed;
    }
    const day = ClubReadingSchedule.discussionDays(reading, timeZone)[position - 1];
    if (day === undefined) {
      throw new RangeError(`position ${position} is outside the reading's stages`);
    }
    if (day < today) {
      return ClubReadingStageStatus.Discussed;
    }
    return ClubReadingSchedule.currentStagePosition(reading, today, timeZone) === position
      ? ClubReadingStageStatus.Current
      : ClubReadingStageStatus.Upcoming;
  }

  /** Whether any discussion instant has already come. */
  static hasHistory(reading: ScheduledReading, now: Date): boolean {
    return reading.stages.some((stage) => stage.discussionAt.getTime() <= now.getTime());
  }

  private static discussionDays(reading: ScheduledReading, timeZone: string): string[] {
    const zone = TimeZone.create(timeZone);
    return reading.stages.map((stage) => zone.localDateOf(stage.discussionAt));
  }

  private static checkPages(stage: StageInput, position: number, totalPages: number | null): ScheduleViolation | null {
    if (!isInteger(stage.pageFrom) || !isInteger(stage.pageTo) || stage.pageFrom < 1 || stage.pageFrom > stage.pageTo) {
      return violation(ClubErrors.CLUB_READING_PAGES_INVALID, { stage: position });
    }
    if (totalPages !== null && stage.pageTo > totalPages) {
      return violation(ClubErrors.CLUB_READING_PAGE_BEYOND_END, { stage: position, totalPages });
    }
    return null;
  }

  private static checkOverlap(
    stage: StageInput,
    position: number,
    previous: StageInput | null,
    next: StageInput | null,
  ): ScheduleViolation | null {
    if (previous && stage.pageFrom <= previous.pageTo) {
      return violation(ClubErrors.CLUB_READING_STAGE_OVERLAP, {
        stage: position,
        previousStage: position - 1,
        previousPageTo: previous.pageTo,
      });
    }
    if (next && stage.pageTo >= next.pageFrom) {
      return violation(ClubErrors.CLUB_READING_STAGE_OVERLAP_NEXT, {
        stage: position,
        nextStage: position + 1,
        nextPageFrom: next.pageFrom,
      });
    }
    return null;
  }

  private static checkChapters(stages: StageInput[], index: number, stage: StageInput): ScheduleViolation | null {
    const position = index + 1;
    if (stage.chapterFrom === null && stage.chapterTo === null) {
      return null;
    }
    const { chapterFrom, chapterTo } = stage;
    if (!isInteger(chapterFrom) || !isInteger(chapterTo) || chapterFrom < 1 || chapterFrom > chapterTo) {
      return violation(ClubErrors.CLUB_READING_CHAPTERS_INVALID, { stage: position });
    }

    const earlier = ClubReadingSchedule.nearestWithChapters(stages, index, -1);
    if (earlier && chapterFrom <= earlier.stage.chapterTo!) {
      return violation(ClubErrors.CLUB_READING_CHAPTER_OVERLAP, { stage: position, otherStage: earlier.position });
    }
    const later = ClubReadingSchedule.nearestWithChapters(stages, index, 1);
    if (later && chapterTo >= later.stage.chapterFrom!) {
      return violation(ClubErrors.CLUB_READING_CHAPTER_OVERLAP, { stage: position, otherStage: later.position });
    }
    return null;
  }

  private static nearestWithChapters(
    stages: StageInput[],
    index: number,
    step: 1 | -1,
  ): { stage: StageInput; position: number } | null {
    for (let other = index + step; other >= 0 && other < stages.length; other += step) {
      const stage = stages[other]!;
      if (isInteger(stage.chapterFrom) && isInteger(stage.chapterTo)) {
        return { stage, position: other + 1 };
      }
    }
    return null;
  }

  private static checkDiscussion(
    stage: StageInput,
    position: number,
    previous: StageInput | null,
    next: StageInput | null,
    context: ScheduleContext,
  ): ScheduleViolation | null {
    const zone = TimeZone.create(context.timeZone);
    const day = zone.localDateOf(stage.discussionAt);
    const outOfOrder = (neighborStage: number | null, neighborDate: string, mustBe: 'after' | 'before' | 'onOrAfter') =>
      violation(ClubErrors.CLUB_READING_DISCUSSION_OUT_OF_ORDER, {
        stage: position,
        neighborStage,
        neighborDate,
        mustBe,
      });

    if (previous === null) {
      if (day < context.startsOn) {
        // Stage 1 may be discussed on the start day itself.
        return outOfOrder(null, context.startsOn, 'onOrAfter');
      }
    } else {
      const previousDay = zone.localDateOf(previous.discussionAt);
      if (day <= previousDay) {
        return outOfOrder(position - 1, previousDay, 'after');
      }
    }
    if (next !== null) {
      const nextDay = zone.localDateOf(next.discussionAt);
      if (day >= nextDay) {
        return outOfOrder(position + 1, nextDay, 'before');
      }
    }
    return null;
  }
}
