import { Result } from '@literaclubs/shared';
import type { EditionSummaryDTO, FindWorkEditionsQuery } from '@literaclubs/catalog';

export class FakeWorkEditionsQuery implements FindWorkEditionsQuery {
  readonly editionsByWork = new Map<string, EditionSummaryDTO[]>();
  failWith?: string;
  calls: string[] = [];

  add(edition: EditionSummaryDTO): void {
    const list = this.editionsByWork.get(edition.workId) ?? [];
    this.editionsByWork.set(edition.workId, [...list, edition]);
  }

  setWork(workId: string, editions: EditionSummaryDTO[]): void {
    this.editionsByWork.set(workId, [...editions]);
  }

  async execute(workId: string): Promise<Result<EditionSummaryDTO[] | null>> {
    this.calls.push(workId);
    if (this.failWith) {
      return Result.fail(this.failWith);
    }
    return Result.ok(this.editionsByWork.get(workId) ?? null);
  }
}
