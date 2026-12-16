import { Result, UseCase } from '@literaclubs/shared';
import type { ShelfStatusDTO } from '../dto';
import type { FindShelfStatusQuery } from '../provider';
import { LibraryCommandInput } from './library-command-input.service';

export interface GetShelfStatusInput {
  accountId: string;
  workId: string;
}

export type GetShelfStatusOutput = ShelfStatusDTO | null;

/** Reads the member's own shelf status of a catalog work (`null` when the book was never added). */
export class GetShelfStatus implements UseCase<GetShelfStatusInput, GetShelfStatusOutput> {
  constructor(private readonly status: FindShelfStatusQuery) {}

  async execute(input: GetShelfStatusInput): Promise<Result<GetShelfStatusOutput>> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.workId);
    if (ids.isFailure) {
      return Result.fail(ids.errors!);
    }
    return this.status.execute(ids.instance.accountId, ids.instance.targetId);
  }
}
