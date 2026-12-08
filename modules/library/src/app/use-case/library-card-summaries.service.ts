import type { WorkSummaryDTO } from '@literaclubs/catalog';
import type { LibraryBookCardDTO, LibraryBookCardRowDTO } from '../dto';

/** Pure helpers for collecting catalog work ids from library card rows and attaching work summaries. */
export class LibraryCardSummaries {
  static uniqueWorkIds(cards: readonly LibraryBookCardRowDTO[]): string[] {
    return [...new Set(cards.map((card) => card.workId))];
  }

  static indexByWorkId(summaries: readonly WorkSummaryDTO[]): Map<string, WorkSummaryDTO> {
    return new Map(summaries.map((summary) => [summary.workId, summary]));
  }

  static attach(
    cards: readonly LibraryBookCardRowDTO[],
    summaries: ReadonlyMap<string, WorkSummaryDTO>,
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
