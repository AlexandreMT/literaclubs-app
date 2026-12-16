import { ClubErrors } from '@literaclubs/club';
import { Result } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';
import { getMessage } from '@/shared/i18n';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** A whole number from 1 up, typed in a field (text) or already a number; fails with `code`. */
function wholeNumberField(code: string) {
  return {
    tryCreate(raw: string | number): Result<{ value: number }> {
      const text = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : '';
      const parsed = /^\d+$/.test(text) ? Number(text) : Number.NaN;
      return Number.isSafeInteger(parsed) && parsed >= 1 ? Result.ok({ value: parsed }) : Result.fail(code);
    },
  };
}

const PageField = wholeNumberField(ClubErrors.CLUB_READING_PAGES_INVALID);
const ChapterField = wholeNumberField(ClubErrors.CLUB_READING_CHAPTERS_INVALID);

const DiscussionDateField = {
  tryCreate(raw: string): Result<{ value: string }> {
    const valid = typeof raw === 'string' && DATE_PATTERN.test(raw) && !Number.isNaN(Date.parse(`${raw}T00:00:00Z`));
    return valid ? Result.ok({ value: raw }) : Result.fail(ClubErrors.CLUB_READING_DISCUSSION_INVALID);
  },
};

const DiscussionTimeField = {
  tryCreate(raw: string): Result<{ value: string }> {
    return typeof raw === 'string' && TIME_PATTERN.test(raw)
      ? Result.ok({ value: raw })
      : Result.fail(ClubErrors.CLUB_READING_DISCUSSION_INVALID);
  },
};

/**
 * One stage of a club reading as the manager types it. `totalPages` is the book's page count when it is known
 * (the last page may not pass it). Field errors use the same codes as the API; the schedule rules that need the
 * neighbouring stages (overlap, order of the discussions) are answered by the API.
 */
export function clubReadingStageSchema(totalPages: number | null) {
  return v
    .defineObject({
      pageFrom: PageField,
      pageTo: PageField,
      chapterFrom: { vo: ChapterField, optional: true },
      chapterTo: { vo: ChapterField, optional: true },
      discussionDate: DiscussionDateField,
      discussionTime: DiscussionTimeField,
    })
    .refine(
      (data) =>
        data.pageFrom === undefined || data.pageTo === undefined || Number(data.pageFrom) <= Number(data.pageTo),
      {
        field: 'pageTo',
        message: getMessage(ClubErrors.CLUB_READING_PAGES_INVALID),
      },
    )
    .refine((data) => totalPages === null || data.pageTo === undefined || Number(data.pageTo) <= totalPages, {
      field: 'pageTo',
      message: getMessage(ClubErrors.CLUB_READING_PAGE_BEYOND_END, { params: { totalPages: totalPages ?? 0 } }),
    })
    .refine((data) => (data.chapterFrom === undefined) === (data.chapterTo === undefined), {
      field: 'chapterTo',
      message: getMessage(ClubErrors.CLUB_READING_CHAPTERS_INVALID),
    })
    .refine(
      (data) =>
        data.chapterFrom === undefined ||
        data.chapterTo === undefined ||
        Number(data.chapterFrom) <= Number(data.chapterTo),
      { field: 'chapterTo', message: getMessage(ClubErrors.CLUB_READING_CHAPTERS_INVALID) },
    );
}
export type ClubReadingStageFormData = v.infer<ReturnType<typeof clubReadingStageSchema>>;
