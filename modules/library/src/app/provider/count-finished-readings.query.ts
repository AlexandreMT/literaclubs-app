import { Result } from '@literaclubs/shared';

/** Counts finished readings of a member whose `finishedOn` falls in the given calendar year. */
export interface CountFinishedReadingsQuery {
  execute(accountId: string, year: number): Promise<Result<number>>;
}
