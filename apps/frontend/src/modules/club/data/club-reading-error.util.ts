import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getMessage, type MessageParams } from '@/shared/i18n';

/** How the screen writes the values an error message needs: a calendar date and a file size. */
export type ClubReadingErrorFormat = { date(day: string): string; size(bytes: number): string };

const DATE_DETAILS = new Set(['availableOn', 'neighborDate']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The message parameters of an API error `details` entry: calendar dates written as dates, `maxBytes` as the
 * `max` size, the page after `previousPageTo` as `next`, and every other text or number as it came.
 */
export function clubReadingErrorParams(detail: unknown, format: ClubReadingErrorFormat): MessageParams {
  if (!isRecord(detail)) return {};
  const params: MessageParams = {};
  for (const [key, value] of Object.entries(detail)) {
    if (key === 'maxBytes' && typeof value === 'number') params.max = format.size(value);
    else if (DATE_DETAILS.has(key) && typeof value === 'string') params[key] = format.date(value);
    else if (typeof value === 'string' || typeof value === 'number') params[key] = value;
  }
  if (typeof detail.previousPageTo === 'number' && params.next === undefined) params.next = detail.previousPageTo + 1;
  return params;
}

/** The text of the first error code of a failed club-reading call, with its parameters. */
export function clubReadingErrorMessage(
  failure: { errors: string[]; details: unknown[] },
  format: ClubReadingErrorFormat,
): string {
  const code = failure.errors[0] ?? DEFAULT_API_ERROR;
  return getMessage(code, { params: clubReadingErrorParams(failure.details[0], format) });
}
