import { CLUB_SLUG_FALLBACK_BASE, CLUB_SLUG_MAX_LENGTH, CLUB_SLUG_NUMBER_MAX } from '../../club.constant';
import { ClubSlug } from './club-slug.vo';

/** Proposes free-address candidates for a club whose first choice is taken. */
export class ClubSlugSuggester {
  /** `<base>-<city>` first when the city gives a slug of its own, then `<base>-2` to `<base>-99`. */
  static candidates(base: string, city: string | null): string[] {
    const suffixes: string[] = [];
    if (city) {
      const citySlug = ClubSlug.fromName(city);
      if (citySlug !== CLUB_SLUG_FALLBACK_BASE) {
        suffixes.push(`-${citySlug}`);
      }
    }
    for (let number = 2; number <= CLUB_SLUG_NUMBER_MAX; number += 1) {
      suffixes.push(`-${number}`);
    }

    const result: string[] = [];
    for (const suffix of suffixes) {
      const candidate = ClubSlugSuggester.withSuffix(base, suffix);
      if (candidate && !ClubSlug.isReserved(candidate) && !result.includes(candidate)) {
        result.push(candidate);
      }
    }
    return result.slice(0, CLUB_SLUG_NUMBER_MAX);
  }

  private static withSuffix(base: string, suffix: string): string | null {
    const room = CLUB_SLUG_MAX_LENGTH - suffix.length;
    const head = base.slice(0, Math.max(room, 0)).replace(/-+$/, '');
    return head.length > 0 && ClubSlug.tryCreate(`${head}${suffix}`).isOk ? `${head}${suffix}` : null;
  }
}
