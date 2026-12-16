import {
  CLUB_READING_SLUG_FALLBACK_BASE,
  CLUB_READING_SLUG_RESERVED,
  CLUB_SLUG_MAX_LENGTH,
  CLUB_SLUG_MIN_LENGTH,
  CLUB_SLUG_NUMBER_MAX,
} from '../../club.constant';
import { ClubSlug } from '../../club/model/club-slug.vo';

/** The address of a reading inside its club, derived from the book title. */
export class ClubReadingSlug {
  /** The title as slug characters; `CLUB_READING_SLUG_FALLBACK_BASE` when fewer than 3 are left. */
  static fromTitle(title: string): string {
    const slug = ClubSlug.normalize(title);
    return slug.length < CLUB_SLUG_MIN_LENGTH ? CLUB_READING_SLUG_FALLBACK_BASE : slug;
  }

  /** `base`, then `base-2` to `base-99`, each cut so the suffix fits; reserved route segments are left out. */
  static candidates(base: string): string[] {
    const suffixes = [''];
    for (let number = 2; number <= CLUB_SLUG_NUMBER_MAX; number += 1) {
      suffixes.push(`-${number}`);
    }

    const result: string[] = [];
    for (const suffix of suffixes) {
      const head = base.slice(0, CLUB_SLUG_MAX_LENGTH - suffix.length).replace(/-+$/, '');
      const candidate = `${head}${suffix}`;
      if (head.length > 0 && !CLUB_READING_SLUG_RESERVED.includes(candidate) && !result.includes(candidate)) {
        result.push(candidate);
      }
    }
    return result;
  }
}
