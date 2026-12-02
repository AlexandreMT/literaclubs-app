import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE } from '@/modules/auth/data/session-token';

const SIGN_IN_ROUTE = '/sign-in';

// A Server Component render cannot delete a cookie, so a token the proxy accepts but the backend
// refuses (`authenticatedFetch` gets a 401) is cleared here before going back to /sign-in.
export function GET(request: NextRequest): NextResponse {
  const response = NextResponse.redirect(new URL(SIGN_IN_ROUTE, request.url));
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
