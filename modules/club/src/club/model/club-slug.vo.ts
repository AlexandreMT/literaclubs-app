import { Result, ValueObject, ValueObjectConfig } from '@literaclubs/shared';
import {
  CLUB_SLUG_FALLBACK_BASE,
  CLUB_SLUG_MAX_LENGTH,
  CLUB_SLUG_MIN_LENGTH,
  CLUB_SLUG_RESERVED,
} from '../../club.constant';
import { ClubErrors } from '../../club.errors';

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export class ClubSlug extends ValueObject<string, ValueObjectConfig> {
  private constructor(value: string) {
    super(value);
  }

  static create(value: string): ClubSlug {
    const result = ClubSlug.tryCreate(value);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(value: string): Result<ClubSlug> {
    const valid =
      typeof value === 'string' &&
      value.length >= CLUB_SLUG_MIN_LENGTH &&
      value.length <= CLUB_SLUG_MAX_LENGTH &&
      SLUG_PATTERN.test(value);
    return valid ? Result.ok(new ClubSlug(value)) : Result.fail(ClubErrors.CLUB_SLUG_INVALID);
  }

  /** A slug derived from free text; falls back to `CLUB_SLUG_FALLBACK_BASE` when nothing usable is left. */
  static fromName(name: string): string {
    const slug = (typeof name === 'string' ? name : '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, CLUB_SLUG_MAX_LENGTH)
      .replace(/-+$/, '');
    return slug.length < CLUB_SLUG_MIN_LENGTH ? CLUB_SLUG_FALLBACK_BASE : slug;
  }

  static isReserved(slug: string): boolean {
    return CLUB_SLUG_RESERVED.includes(slug);
  }
}
