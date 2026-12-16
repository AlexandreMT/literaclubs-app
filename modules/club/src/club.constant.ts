export const CLUB_NAME_MAX_LENGTH = 60;
export const CLUB_DESCRIPTION_MAX_LENGTH = 600;
export const CLUB_CITY_MAX_LENGTH = 80;
export const CLUB_AUDIENCE_MAX_LENGTH = 200;
export const CLUB_RULES_MAX_LENGTH = 1000;
export const CLUB_GENRES_MAX = 5;
export const CLUB_MEMBER_LIMIT_MIN = 2;
export const CLUB_MEMBER_LIMIT_MAX = 10000;
export const CLUB_SLUG_MIN_LENGTH = 3;
export const CLUB_SLUG_MAX_LENGTH = 60;
export const CLUB_SLUG_FALLBACK_BASE = 'club';
export const CLUB_SLUG_NUMBER_MAX = 99;

/** Route segments under `/clubs/` (current and planned) that a club address can never take. */
export const CLUB_SLUG_RESERVED: readonly string[] = ['new', 'drafts', 'slug-availability', 'edit', 'search', 'map'];

export const CLUB_READING_SLUG_FALLBACK_BASE = 'reading';

/** Route segments under `/clubs/:slug/readings/` a reading address can never take (`current` is a route). */
export const CLUB_READING_SLUG_RESERVED: readonly string[] = ['readings', 'new', 'current'];

/** Materials allowed per stage, and for the whole reading (counted separately). */
export const CLUB_READING_MATERIAL_LIMIT = 20;
export const CLUB_READING_MATERIAL_TITLE_MAX_LENGTH = 120;
export const CLUB_READING_MATERIAL_DESCRIPTION_MAX_LENGTH = 120;
