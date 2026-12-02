'use server';

import { redirect } from 'next/navigation';
import { signInRequest, signUpRequest } from './auth-api.client';
import { deleteSessionCookie, setSessionCookie } from './session';
import { decodeSessionToken } from './session-token';

export type AuthActionResult = { ok: true } | { ok: false; errors: string[] };

const DEFAULT_API_ERROR = 'DEFAULT_API_ERROR';
const SIGN_IN_ROUTE = '/sign-in';

export async function signUpAction(input: { name: string; email: string; password: string }): Promise<AuthActionResult> {
  const result = await signUpRequest({ name: input.name, email: input.email, password: input.password });
  return result.ok ? { ok: true } : { ok: false, errors: result.errors };
}

/** Stores the JWT in the HttpOnly session cookie; the token never goes back to the browser. */
export async function signInAction(input: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<AuthActionResult> {
  const result = await signInRequest({ email: input.email, password: input.password });
  if (!result.ok) return { ok: false, errors: result.errors };

  // A token the proxy would refuse would leave the user bouncing back to /sign-in.
  if (decodeSessionToken(result.data.accessToken) === null) return { ok: false, errors: [DEFAULT_API_ERROR] };

  await setSessionCookie(result.data.accessToken, input.rememberMe === true);
  return { ok: true };
}

export async function signOutAction(): Promise<never> {
  await deleteSessionCookie();
  redirect(SIGN_IN_ROUTE);
}
