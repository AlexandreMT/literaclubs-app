import { getErrorMessage, getMessage } from '@/shared/i18n';
import { CLUB_COVER_MAX_BYTES, CLUB_COVER_TYPES } from './club.constant';
import { formatByteSize } from './club-display.util';

const IMAGE_TOO_LARGE = 'IMAGE_TOO_LARGE';
const IMAGE_INVALID_TYPE = 'IMAGE_INVALID_TYPE';

/** What the browser can tell before uploading: a file over 5 MB or not JPG/PNG. Orientation is judged by the API. */
export function coverRefusalOf(file: File): string | null {
  if (!CLUB_COVER_TYPES.includes(file.type)) return IMAGE_INVALID_TYPE;
  if (file.size > CLUB_COVER_MAX_BYTES) return IMAGE_TOO_LARGE;
  return null;
}

/** The refusal in words; "too large" names the real size of the file the person picked. */
export function coverErrorMessage(errors: string[], details: unknown[], file: File | null, locale: string): string {
  if (errors.includes(IMAGE_TOO_LARGE)) {
    const limits = details.find(isRecord);
    const maxBytes = typeof limits?.maxBytes === 'number' ? limits.maxBytes : CLUB_COVER_MAX_BYTES;
    const actualBytes = typeof limits?.actualBytes === 'number' ? limits.actualBytes : file?.size;
    if (actualBytes !== undefined) {
      return getMessage(IMAGE_TOO_LARGE, {
        locale,
        params: { actual: formatByteSize(actualBytes, locale), max: formatByteSize(maxBytes, locale) },
      });
    }
  }
  return getErrorMessage({ errors }, { locale });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
