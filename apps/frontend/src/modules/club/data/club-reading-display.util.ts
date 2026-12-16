import type { ClubReadingStageStatus, ClubReadingState, ClubReadingSummaryDTO } from '@literaclubs/club';

/** The part of the book a stage covers: pages always, chapters when the creator gave them. */
export type ReadingExcerpt = { pageFrom: number; pageTo: number; chapterFrom: number | null; chapterTo: number | null };

/** A mark of the stage strip: discussed, current, or still ahead. */
export type StageMark = 'done' | 'now' | 'next';

/** The options that show a calendar date as it reads, with `calendarDate`: "20 de dezembro". */
export const CALENDAR_DAY_FORMAT = { day: 'numeric', month: 'long', timeZone: 'UTC' } as const;

/**
 * A `YYYY-MM-DD` calendar date as a `Date` at noon UTC. Formatted with `timeZone: 'UTC'`
 * (`CALENDAR_DAY_FORMAT`), it shows the same day in every zone: calendar dates are never converted.
 */
export function calendarDate(day: string): Date {
  return new Date(`${day}T12:00:00.000Z`);
}

export function sameCalendarMonth(left: string, right: string): boolean {
  return left.slice(0, 7) === right.slice(0, 7);
}

export function chaptersOf(excerpt: ReadingExcerpt): { from: number; to: number } | null {
  return excerpt.chapterFrom !== null && excerpt.chapterTo !== null
    ? { from: excerpt.chapterFrom, to: excerpt.chapterTo }
    : null;
}

/** The type a person reads for a file (`application/pdf` → "PDF", `image/jpeg` → "JPEG"). */
export function documentTypeLabel(mimeType: string): string {
  return (mimeType.split('/')[1] ?? mimeType).toUpperCase();
}

export function stageMarkOf(status: `${ClubReadingStageStatus}`): StageMark {
  if (status === 'discussed') return 'done';
  return status === 'current' ? 'now' : 'next';
}

/** The strip of a reading in the club's list: before the current stage discussed, nothing done while scheduled. */
export function summaryMarks(summary: ClubReadingSummaryDTO): StageMark[] {
  const state: `${ClubReadingState}` = summary.state;
  return Array.from({ length: summary.stageCount }, (_, index) => {
    const position = index + 1;
    if (state === 'scheduled') return 'next';
    if (state === 'awaiting_conclusion' || state === 'concluded') return 'done';
    if (position < summary.currentStage.position) return 'done';
    return position === summary.currentStage.position ? 'now' : 'next';
  });
}
