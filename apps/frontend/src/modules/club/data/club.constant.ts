// Codes only: the names come from `Intl.DisplayNames` in the UI locale, so no text lives here.

/** ISO 639-1 codes offered for the club language, `pt` first. */
export const CLUB_LANGUAGE_OPTIONS: readonly string[] = ['pt', 'en', 'es', 'fr', 'it', 'de', 'ja', 'zh', 'ar', 'ru'];

/** ISO 3166-1 alpha-2 codes offered for the club country, `BR` first. */
export const CLUB_COUNTRY_OPTIONS: readonly string[] = [
  'BR',
  'PT',
  'US',
  'GB',
  'ES',
  'FR',
  'IT',
  'DE',
  'AR',
  'MX',
  'CO',
  'CL',
  'AO',
  'MZ',
  'JP',
];

export const CLUB_DEFAULT_LANGUAGE = 'pt';
export const CLUB_DEFAULT_COUNTRY = 'BR';

/** Genre suggestions shown while typing in the audience step. */
export const CLUB_GENRE_SEARCH_LIMIT = 8;

/** The cover limits the media module enforces (`IMAGE_MAX_BYTES`), checked in the browser before uploading. */
export const CLUB_COVER_MAX_BYTES = 5 * 1024 * 1024;
export const CLUB_COVER_TYPES: readonly string[] = ['image/jpeg', 'image/png'];

/** The brand cover shown when a club has none. */
export const CLUB_DEFAULT_COVER = '/images/club-cover-default.webp';

/** Pause before the slug check and the genre search run while the person types. */
export const CLUB_SLUG_CHECK_DELAY_MS = 400;
export const CLUB_GENRE_SEARCH_DELAY_MS = 250;

/** The public host shown and copied in a club's link (`literaclubs.com/clubs/<slug>`). */
export const CLUB_PUBLIC_HOST = 'literaclubs.com';

/** How long "Copiado" stays on the copy button before it reads "Copiar" again. */
export const CLUB_COPIED_FEEDBACK_MS = 2000;

/** The material limits the media module enforces (`DOCUMENT_MAX_BYTES`), checked in the browser before uploading. */
export const CLUB_READING_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const CLUB_READING_DOCUMENT_TYPES: readonly string[] = ['application/pdf', 'image/jpeg', 'image/png'];
