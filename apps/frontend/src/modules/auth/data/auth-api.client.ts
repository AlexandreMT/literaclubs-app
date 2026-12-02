import 'server-only';

import { redirect } from 'next/navigation';
import type { AuthenticatedUser } from '@literaclubs/shared';
import type { UserDTO } from '@literaclubs/auth';
import { getSessionToken } from './session';

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; errors: string[] };
export type SignInData = { accessToken: string; user: AuthenticatedUser };

const DEFAULT_API_ERROR = 'DEFAULT_API_ERROR';
const NETWORK_ERROR_STATUS = 0;
const SERVER_ERROR_STATUS = 500;
const UNAUTHORIZED_STATUS = 401;
const SIGN_IN_ROUTE = '/sign-in';
const SIGN_OUT_ROUTE = '/sign-out';

export async function signUpRequest(body: { name: string; email: string; password: string }): Promise<ApiResult<UserDTO>> {
  return postJson('/auth/sign-up', body, isUserDTO);
}

export async function signInRequest(body: { email: string; password: string }): Promise<ApiResult<SignInData>> {
  return postJson('/auth/sign-in', body, isSignInData);
}

/**
 * Calls the backend as the signed-in user (`Authorization: Bearer <session cookie>`).
 * Without a valid session it redirects to /sign-in; on a backend 401 it redirects to /sign-out,
 * the route handler that clears the cookie the backend refused.
 */
export async function authenticatedFetch(path: string, init?: RequestInit): Promise<Response> {
  const token = await getSessionToken();
  if (token === null) redirect(SIGN_IN_ROUTE);

  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(apiUrl(path), { ...init, headers });
  if (response.status === UNAUTHORIZED_STATUS) redirect(SIGN_OUT_ROUTE);

  return response;
}

async function postJson<T>(path: string, body: object, isData: (value: unknown) => value is T): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return failure(NETWORK_ERROR_STATUS, [DEFAULT_API_ERROR]);
  }

  const payload = await readJson(response);
  if (response.ok) {
    return isData(payload) ? { ok: true, data: payload } : failure(response.status, [DEFAULT_API_ERROR]);
  }

  return failure(response.status, errorCodesOf(response.status, payload));
}

function apiUrl(path: string): string {
  const base = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? '';
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

// The backend error body is `ApiErrorResponse`: `message` is a list of error codes. A 5xx carries
// a sentence, not a code, so it becomes the generic API error.
function errorCodesOf(status: number, payload: unknown): string[] {
  if (status >= SERVER_ERROR_STATUS || !isRecord(payload) || !Array.isArray(payload.message)) {
    return [DEFAULT_API_ERROR];
  }

  const codes = payload.message.filter((code): code is string => typeof code === 'string' && code.length > 0);
  return codes.length > 0 ? codes : [DEFAULT_API_ERROR];
}

function failure(status: number, errors: string[]): { ok: false; status: number; errors: string[] } {
  return { ok: false, status, errors };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAuthenticatedUser(value: unknown): value is AuthenticatedUser {
  return (
    isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string' && typeof value.email === 'string'
  );
}

function isUserDTO(value: unknown): value is UserDTO {
  return isAuthenticatedUser(value) && (!('avatarUrl' in value) || typeof value.avatarUrl === 'string');
}

function isSignInData(value: unknown): value is SignInData {
  return isRecord(value) && typeof value.accessToken === 'string' && isAuthenticatedUser(value.user);
}
