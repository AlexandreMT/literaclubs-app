import type { FindWorkSummariesQuery, WorkSummaryDTO } from '@literaclubs/catalog';
import { Result, UseCase } from '@literaclubs/shared';
import type { LibraryShelvesDTO, LibraryShelvesRowsDTO } from '../dto';
import type { FindLibraryShelvesQuery } from '../provider';
import { LibraryCardSummaries } from './library-card-summaries.service';
import { LibraryCommandInput } from './library-command-input.service';

export interface GetLibraryShelvesInput {
  accountId: string;
  year: number;
}

export type GetLibraryShelvesOutput = LibraryShelvesDTO;

/** Joins catalog work summaries onto the member's shelves, dropping books whose work is absent from the catalog. */
export class GetLibraryShelves implements UseCase<GetLibraryShelvesInput, GetLibraryShelvesOutput> {
  constructor(
    private readonly rows: FindLibraryShelvesQuery,
    private readonly works: FindWorkSummariesQuery,
  ) {}

  async execute(input: GetLibraryShelvesInput): Promise<Result<GetLibraryShelvesOutput>> {
    const accountId = LibraryCommandInput.requireId(input.accountId);
    if (accountId.isFailure) {
      return Result.fail(accountId.errors!);
    }

    const shelves = await this.rows.execute(accountId.instance, input.year);
    if (shelves.isFailure) {
      return Result.fail(shelves.errors!);
    }

    const summaries = await this.loadSummaries(shelves.instance);
    if (summaries.isFailure) {
      return Result.fail(summaries.errors!);
    }

    return Result.ok(this.mergeShelves(shelves.instance, summaries.instance));
  }

  private async loadSummaries(shelves: LibraryShelvesRowsDTO): Promise<Result<Map<string, WorkSummaryDTO>>> {
    const workIds = LibraryCardSummaries.uniqueWorkIds([
      ...shelves.reading,
      ...shelves.toReadSample,
      ...shelves.recentFinished,
    ]);
    if (workIds.length === 0) {
      return Result.ok(new Map());
    }

    const result = await this.works.execute(workIds);
    if (result.isFailure) {
      return Result.fail(result.errors!);
    }

    return Result.ok(LibraryCardSummaries.indexByWorkId(result.instance));
  }

  private mergeShelves(shelves: LibraryShelvesRowsDTO, summaries: Map<string, WorkSummaryDTO>): LibraryShelvesDTO {
    return {
      reading: LibraryCardSummaries.attach(shelves.reading, summaries),
      toReadSample: LibraryCardSummaries.attach(shelves.toReadSample, summaries),
      recentFinished: LibraryCardSummaries.attach(shelves.recentFinished, summaries),
      counts: { ...shelves.counts },
      finishedThisYear: shelves.finishedThisYear,
      year: shelves.year,
    };
  }
}
