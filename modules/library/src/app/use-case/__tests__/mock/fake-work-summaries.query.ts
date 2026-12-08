import { Result } from '@literaclubs/shared';
import type { FindWorkSummariesQuery, WorkSummaryDTO } from '@literaclubs/catalog';

export class FakeWorkSummariesQuery implements FindWorkSummariesQuery {
  readonly works = new Map<string, WorkSummaryDTO>();
  failWith?: string;
  calls: string[][] = [];

  add(work: WorkSummaryDTO): void {
    this.works.set(work.workId, work);
  }

  async execute(workIds: string[]): Promise<Result<WorkSummaryDTO[]>> {
    this.calls.push([...workIds]);
    if (this.failWith) {
      return Result.fail(this.failWith);
    }
    return Result.ok(workIds.flatMap((id) => this.works.get(id) ?? []));
  }
}
