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
