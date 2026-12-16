// Pure values (no Next imports), shared by proxy.ts, route handlers, server actions and modules.
export const HOME_ROUTE = '/';
export const SIGN_IN_ROUTE = '/sign-in';
export const SIGN_UP_ROUTE = '/sign-up';
export const SIGN_OUT_ROUTE = '/sign-out';
export const PROFILE_ROUTE = '/profile';
export const CONFIRM_EMAIL_ROUTE = '/confirm-email';
export const CLUBS_ROUTE = '/clubs';
export const NEW_CLUB_ROUTE = '/clubs/new';
export const NEW_CLUB_COVER_ROUTE = '/clubs/new/cover';

/** The public page of a club; the slug is `a-z0-9-`, so it needs no escaping. */
export function clubRoute(slug: string): string {
  return `${CLUBS_ROUTE}/${slug}`;
}

/** The page of one reading of a club; both slugs are `a-z0-9-`. */
export function clubReadingRoute(slug: string, readingSlug: string): string {
  return `${clubRoute(slug)}/readings/${readingSlug}`;
}

/** Where a manager starts a new reading of the club. */
export function newClubReadingRoute(slug: string): string {
  return `${clubRoute(slug)}/readings/new`;
}

/** The upload route handler of a reading's materials. */
export function clubReadingMaterialsRoute(slug: string, readingSlug: string): string {
  return `${clubReadingRoute(slug, readingSlug)}/materials`;
}
