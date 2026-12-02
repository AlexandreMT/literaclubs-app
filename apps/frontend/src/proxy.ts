import { NextResponse, type NextRequest } from 'next/server';
import { HOME_ROUTE, SIGN_IN_ROUTE, SIGN_OUT_ROUTE, SIGN_UP_ROUTE } from '@/modules/auth/data/auth.constant';
import { decodeSessionToken, SESSION_COOKIE } from '@/modules/auth/data/session-token';

const PUBLIC_ROUTES = ['/', SIGN_IN_ROUTE, SIGN_UP_ROUTE, SIGN_OUT_ROUTE];
const AUTH_ROUTES = [SIGN_IN_ROUTE, SIGN_UP_ROUTE];

// Optimistic check only: the backend validates the JWT on every call. A cookie that
// `decodeSessionToken` refuses (expired, corrupt) counts as absent and is deleted on the response.
export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const user = decodeSessionToken(token);

  const response = routeFor(request, pathname, user !== null);
  if (token !== undefined && user === null) response.cookies.delete(SESSION_COOKIE);

  return response;
}

function routeFor(request: NextRequest, pathname: string, hasSession: boolean): NextResponse {
  if (!hasSession && !PUBLIC_ROUTES.includes(pathname)) {
    return NextResponse.redirect(new URL(SIGN_IN_ROUTE, request.url));
  }

  if (hasSession && AUTH_ROUTES.includes(pathname)) {
    return NextResponse.redirect(new URL(HOME_ROUTE, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
