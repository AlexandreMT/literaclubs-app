'use server';

import { redirect } from 'next/navigation';
import { SIGN_IN_ROUTE } from '@/shared/routes.constant';
import { deleteSessionCookie } from '@/shared/session/session';
import { signUpRequest } from './auth-api.client';

export type AuthActionResult = { ok: true } | { ok: false; errors: string[] };
export type SignInActionResult = { ok: true; redirectTo: string } | { ok: false; errors: string[] };
/**
 * The Server Action the sign-in form submits to. The app composes it (`app/(public)/sign-in/actions.ts`)
 * from `establishSession` and the post-sign-in route; it returns only the route or error codes, never the token.
 */
export type SignInSubmitAction = (input: {
  email: string;
  password: string;
  rememberMe: boolean;
}) => Promise<SignInActionResult>;

export async function signUpAction(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthActionResult> {
  const result = await signUpRequest({ name: input.name, email: input.email, password: input.password });
  return result.ok ? { ok: true } : { ok: false, errors: result.errors };
}

export async function signOutAction(): Promise<never> {
  await deleteSessionCookie();
  redirect(SIGN_IN_ROUTE);
}
