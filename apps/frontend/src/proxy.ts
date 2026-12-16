import { CLUB_READING_SLUG_RESERVED, CLUB_SLUG_RESERVED } from '@literaclubs/club';
import { NextResponse, type NextRequest } from 'next/server';
import { fetchPlatformPermissions } from '@/modules/access/data/access-proxy-api.client';
import {
  ADMIN_HIDDEN_ROUTE,
  adminRouteAccess,
  isAdminPath,
  postAuthRoute,
} from '@/modules/access/data/admin-route-access.util';
import {
  CLUBS_ROUTE,
  CONFIRM_EMAIL_ROUTE,
  SIGN_IN_ROUTE,
  SIGN_OUT_ROUTE,
  SIGN_UP_ROUTE,
} from '@/shared/routes.constant';
import { decodeSessionToken, REMEMBER_COOKIE, SESSION_COOKIE } from '@/shared/session/session-token';

const PUBLIC_ROUTES = ['/', SIGN_IN_ROUTE, SIGN_UP_ROUTE, SIGN_OUT_ROUTE, CONFIRM_EMAIL_ROUTE];
const AUTH_ROUTES = [SIGN_IN_ROUTE, SIGN_UP_ROUTE];

// Optimistic check only: the backend validates the JWT on every call. A cookie that
// `decodeSessionToken` refuses (expired, corrupt) counts as absent and is deleted on the response.
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const user = decodeSessionToken(token);

  const response = await routeFor(request, pathname, user !== null ? (token ?? null) : null);
  if (token !== undefined && user === null) {
    response.cookies.delete(SESSION_COOKIE);
    response.cookies.delete(REMEMBER_COOKIE);
  }

  return response;
}

async function routeFor(request: NextRequest, pathname: string, sessionToken: string | null): Promise<NextResponse> {
  if (sessionToken === null && !PUBLIC_ROUTES.includes(pathname) && !isPublicClubPath(pathname)) {
    return NextResponse.redirect(new URL(SIGN_IN_ROUTE, request.url));
  }

  if (sessionToken !== null && AUTH_ROUTES.includes(pathname)) {
    const permissions = await fetchPlatformPermissions(sessionToken);
    return NextResponse.redirect(new URL(postAuthRoute(permissions), request.url));
  }

  if (sessionToken !== null && isAdminPath(pathname)) return adminRouteFor(request, pathname, sessionToken);

  return NextResponse.next();
}

/**
 * `/clubs/<slug>` and `/clubs/<slug>/readings/<readingSlug>`: a segment that is not a reserved word
 * (`new`, `drafts`, ...). Anything deeper (`/materials`) needs a session.
 */
function isPublicClubPath(pathname: string): boolean {
  const prefix = `${CLUBS_ROUTE}/`;
  if (!pathname.startsWith(prefix)) return false;
  const segments = pathname.slice(prefix.length).replace(/\/$/, '').split('/');
  const [slug, readings, readingSlug] = segments;
  if (slug === undefined || slug === '' || CLUB_SLUG_RESERVED.includes(slug)) return false;
  if (segments.length === 1) return true;
  return (
    segments.length === 3 &&
    readings === 'readings' &&
    readingSlug !== undefined &&
    readingSlug !== '' &&
    !CLUB_READING_SLUG_RESERVED.includes(readingSlug)
  );
}

/**
 * The admin panel is decided here, before anything renders: with Cache Components a `notFound()` in a layout
 * streams after the static shell, so the status would be 200 and reveal that the area exists. The layouts still
 * check the same permissions. Permissions that cannot be read leave the decision to the page (its error page).
 */
async function adminRouteFor(request: NextRequest, pathname: string, sessionToken: string): Promise<NextResponse> {
  const permissions = await fetchPlatformPermissions(sessionToken);
  if (permissions === null) return NextResponse.next();

  const access = adminRouteAccess(pathname, permissions);
  if (access.kind === 'notFound') return NextResponse.rewrite(new URL(ADMIN_HIDDEN_ROUTE, request.url));
  if (access.kind === 'redirect') return NextResponse.redirect(new URL(access.href, request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
