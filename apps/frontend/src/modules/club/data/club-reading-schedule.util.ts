import { formatByteSize } from './club-display.util';

const DEFAULT_DISCUSSION_TIME = '19:00';
const DAYS_BY_CADENCE: Record<string, number> = { weekly: 7, biweekly: 14 };

export type SuggestedDiscussion = { date: string; time: string };

/** `YYYY-MM-DD` of `now` as the calendar reads in `timeZone` (for the club, not the browser). */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  // design-recipe-allow: a machine-readable date (`YYYY-MM-DD`), not text shown to a person, so the locale is fixed.
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(now)
    .reduce<Record<string, string>>((all, part) => ({ ...all, [part.type]: part.value }), {});
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * The day and time to offer for the next stage's discussion, counted from the previous stage's discussion
 * (or the reading start for stage 1). No cadence, or `no_fixed_date`, suggests nothing.
 */
export function suggestNextDiscussion(
  cadence: string | null,
  previous: SuggestedDiscussion | null,
  startsOn: string,
): SuggestedDiscussion | null {
  const from = previous?.date ?? startsOn;
  const time = previous?.time ?? DEFAULT_DISCUSSION_TIME;
  if (cadence === null) return null;

  const days = DAYS_BY_CADENCE[cadence];
  if (days !== undefined) return { date: addDays(from, days), time };
  if (cadence === 'monthly') return { date: addMonth(from), time };
  return null;
}

/** The pages to offer for the next stage: right after the last one, up to the end of the book when known. */
export function suggestNextPages(
  lastPageTo: number | null,
  totalPages: number | null,
): { pageFrom: number; pageTo: number | null } {
  return { pageFrom: (lastPageTo ?? 0) + 1, pageTo: totalPages };
}

export type StageAnchor = 'pages' | 'chapters' | 'discussion' | 'startsOn' | 'form';

/**
 * The field of the stage form that shows an API error code; a code that names no field (a conflict, a concluded
 * reading, a refusal, an unknown code) shows at the form.
 */
export function stageAnchorFor(errorCode: string): StageAnchor {
  switch (errorCode) {
    case 'CLUB_READING_PAGES_INVALID':
    case 'CLUB_READING_PAGE_BEYOND_END':
    case 'CLUB_READING_STAGE_OVERLAP':
    case 'CLUB_READING_STAGE_OVERLAP_NEXT':
      return 'pages';
    case 'CLUB_READING_CHAPTERS_INVALID':
    case 'CLUB_READING_CHAPTER_OVERLAP':
      return 'chapters';
    case 'CLUB_READING_DISCUSSION_INVALID':
    case 'CLUB_READING_DISCUSSION_OUT_OF_ORDER':
      return 'discussion';
    case 'CLUB_READING_STARTS_ON_INVALID':
      return 'startsOn';
    default:
      return 'form';
  }
}

/** A file size in words (`1258291` → "1,2 MB"); rounded up so a file just over a limit never reads as the limit. */
export function formatDocumentSize(bytes: number, locale: string): string {
  return formatByteSize(bytes, locale);
}

function addDays(date: string, days: number): string {
  const moment = new Date(`${date}T00:00:00Z`);
  moment.setUTCDate(moment.getUTCDate() + days);
  return moment.toISOString().slice(0, 10);
}

function addMonth(date: string): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const lastDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
  return `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}
