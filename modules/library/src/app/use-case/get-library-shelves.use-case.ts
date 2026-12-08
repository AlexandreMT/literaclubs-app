import type { FindWorkSummariesQuery, WorkSummaryDTO } from '@literaclubs/catalog';
import { Result, UseCase } from '@literaclubs/shared';
import type { LibraryBookCardDTO, LibraryBookCardRowDTO, LibraryShelvesDTO, LibraryShelvesRowsDTO } from '../dto';
import type { FindLibraryShelvesQuery } from '../provider';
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
    const workIds = this.collectUniqueWorkIds(shelves);
    if (workIds.length === 0) {
      return Result.ok(new Map());
    }

    const result = await this.works.execute(workIds);
    if (result.isFailure) {
      return Result.fail(result.errors!);
    }

    return Result.ok(new Map(result.instance.map((summary) => [summary.workId, summary])));
  }

  private collectUniqueWorkIds(shelves: LibraryShelvesRowsDTO): string[] {
    const allCards = [...shelves.reading, ...shelves.toReadSample, ...shelves.recentFinished];
    return [...new Set(allCards.map((card) => card.workId))];
  }

  private mergeShelves(shelves: LibraryShelvesRowsDTO, summaries: Map<string, WorkSummaryDTO>): LibraryShelvesDTO {
    return {
      reading: this.attachSummaries(shelves.reading, summaries),
      toReadSample: this.attachSummaries(shelves.toReadSample, summaries),
      recentFinished: this.attachSummaries(shelves.recentFinished, summaries),
      counts: { ...shelves.counts },
      finishedThisYear: shelves.finishedThisYear,
      year: shelves.year,
    };
  }

  private attachSummaries(
    cards: readonly LibraryBookCardRowDTO[],
    summaries: Map<string, WorkSummaryDTO>,
  ): LibraryBookCardDTO[] {
    return cards.flatMap((card) => {
      const summary = summaries.get(card.workId);
      if (summary === undefined) {
        return [];
      }
      return [
        {
          ...card,
          title: summary.title,
          authors: summary.authors,
          coverUrl: summary.defaultEdition?.coverUrl,
        },
      ];
    });
  }
}
