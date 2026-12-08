import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { GOAL_YEAR_MIN } from '../../gamification.constant';
import { GamificationErrors } from '../../gamification.errors';
import { GoalTarget } from './goal-target.vo';

export interface ReadingGoalProps extends EntityProps {
  accountId: string;
  year: number;
  targetBooks: number;
}

/** A reader's personal annual book-count goal for a given calendar year. */
export class ReadingGoal extends Entity<ReadingGoal, ReadingGoalProps> {
  private constructor(props: ReadingGoalProps) {
    super(props);
  }

  static create(props: ReadingGoalProps): ReadingGoal {
    const result = ReadingGoal.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: ReadingGoalProps): Result<ReadingGoal> {
    const id = Id.tryCreate(props.id);
    const accountId = props.accountId ? Id.tryCreate(props.accountId) : Result.fail<Id>('INVALID_ID');
    const year =
      typeof props.year === 'number' && Number.isInteger(props.year) && props.year >= GOAL_YEAR_MIN
        ? Result.ok(props.year)
        : Result.fail<number>(GamificationErrors.GOAL_YEAR_INVALID);
    const targetBooks = GoalTarget.tryCreate(props.targetBooks);

    const combined = Result.combine([id, accountId, year, targetBooks]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok(
      new ReadingGoal({
        ...props,
        id: id.instance.value,
        accountId: accountId.instance.value,
        year: year.instance,
        targetBooks: targetBooks.instance.value,
      }),
    );
  }

  get accountId(): string {
    return this.props.accountId;
  }

  get year(): number {
    return this.props.year;
  }

  get targetBooks(): number {
    return this.props.targetBooks;
  }

  changeTarget(targetBooks: number, now: Date): Result<ReadingGoal> {
    return this.cloneWith({ targetBooks, updatedAt: now });
  }
}
