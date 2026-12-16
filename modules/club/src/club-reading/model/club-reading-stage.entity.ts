import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';

/** A stored reading whose structure is broken (never a person's input, so not a `ClubErrors` code). */
export const CLUB_READING_INVALID = 'CLUB_READING_INVALID';

/** What a person sends for a stage: the page range, optional chapter range and the discussion instant. */
export type StageInput = {
  pageFrom: number;
  pageTo: number;
  chapterFrom: number | null;
  chapterTo: number | null;
  discussionAt: Date;
};

export interface ClubReadingStageProps extends EntityProps {
  position: number;
  pageFrom: number;
  pageTo: number;
  chapterFrom: number | null;
  chapterTo: number | null;
  discussionAt: Date;
}

export function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

export function isValidInstant(value: unknown): value is Date {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

/** One stretch of a reading, discussed at `discussionAt`. Schedule rules live in `ClubReadingSchedule`. */
export class ClubReadingStage extends Entity<ClubReadingStage, ClubReadingStageProps> {
  private constructor(props: ClubReadingStageProps) {
    super(props);
  }

  static create(props: ClubReadingStageProps): ClubReadingStage {
    const result = ClubReadingStage.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  /** Structure only: id, a positive position and pages, chapters both `null` or positive, a valid instant. */
  static tryCreate(props: ClubReadingStageProps): Result<ClubReadingStage> {
    const id = Id.tryCreate(props.id);
    if (id.isFailure) {
      return Result.fail(id.errors!);
    }
    if (!isPositiveInteger(props.position)) {
      return Result.fail(CLUB_READING_INVALID);
    }
    if (!isPositiveInteger(props.pageFrom) || !isPositiveInteger(props.pageTo)) {
      return Result.fail(ClubErrors.CLUB_READING_PAGES_INVALID);
    }
    const chaptersValid = [props.chapterFrom, props.chapterTo].every(
      (chapter) => chapter === null || isPositiveInteger(chapter),
    );
    if (!chaptersValid) {
      return Result.fail(ClubErrors.CLUB_READING_CHAPTERS_INVALID);
    }
    if (!isValidInstant(props.discussionAt)) {
      return Result.fail(ClubErrors.CLUB_READING_DISCUSSION_INVALID);
    }
    return Result.ok(new ClubReadingStage({ ...props, id: id.instance.value }));
  }
}
