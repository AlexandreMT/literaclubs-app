'use server';

import { redirect } from 'next/navigation';
import { fetchPlatformPermissions } from '@/modules/access/data/access-proxy-api.client';
import { postAuthRoute } from '@/modules/access/data/admin-route-access.util';
import { signInRequest, signUpRequest } from './auth-api.client';
import { DEFAULT_API_ERROR, SIGN_IN_ROUTE } from './auth.constant';
import { deleteSessionCookie, setSessionCookie } from './session';
import { decodeSessionToken } from './session-token';

export type AuthActionResult = { ok: true } | { ok: false; errors: string[] };
export type SignInActionResult = { ok: true; redirectTo: string } | { ok: false; errors: string[] };

export async function signUpAction(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthActionResult> {
  const result = await signUpRequest({ name: input.name, email: input.email, password: input.password });
  return result.ok ? { ok: true } : { ok: false, errors: result.errors };
}

/** Stores the JWT in the HttpOnly session cookie and resolves the destination on the server; the token never goes back to the browser. */
export async function signInAction(input: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<SignInActionResult> {
  const result = await signInRequest({ email: input.email, password: input.password });
  if (!result.ok) return { ok: false, errors: result.errors };

  // A token the proxy would refuse would leave the user bouncing back to /sign-in.
  if (decodeSessionToken(result.data.accessToken) === null) return { ok: false, errors: [DEFAULT_API_ERROR] };

  await setSessionCookie(result.data.accessToken, input.rememberMe === true);
  const permissions = await fetchPlatformPermissions(result.data.accessToken);
  return { ok: true, redirectTo: postAuthRoute(permissions) };
}

export async function signOutAction(): Promise<never> {
  await deleteSessionCookie();
  redirect(SIGN_IN_ROUTE);
}
