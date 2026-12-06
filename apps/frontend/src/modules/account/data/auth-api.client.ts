import 'server-only';

import { redirect, unstable_rethrow } from 'next/navigation';
import type { AuthenticatedUser } from '@literaclubs/shared';
import type { AccountDTO } from '@literaclubs/account';
import { apiUrl } from './api-url';
import { DEFAULT_API_ERROR, SIGN_IN_ROUTE, SIGN_OUT_ROUTE } from './auth.constant';
import { getSessionToken } from './session';

export type ApiFailure = { ok: false; status: number; errors: string[]; details: unknown[] };
export type ApiResult<T> = { ok: true; data: T } | ApiFailure;
export type SignInData = { accessToken: string; user: AuthenticatedUser };

const NETWORK_ERROR_STATUS = 0;
const INTERNAL_ERROR_STATUS = 500;
const UNAUTHORIZED_STATUS = 401;

export async function signUpRequest(body: {
  name: string;
  email: string;
  password: string;
}): Promise<ApiResult<AccountDTO>> {
  return postJson('/auth/sign-up', body, isAccountDTO);
}

export async function signInRequest(body: { email: string; password: string }): Promise<ApiResult<SignInData>> {
  return postJson('/auth/sign-in', body, isSignInData);
}

/** Public: the link in the e-mail carries the token; no session needed. */
export async function confirmEmailChangeRequest(token: string): Promise<ApiResult<{ userId: string }>> {
  return postJson('/auth/email-change/confirm', { token }, isUserIdData);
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

/**
 * Calls the backend as the signed-in user and reads the JSON answer: the data when it has the
 * expected shape, otherwise the error codes and their `details`. An unreachable API is the generic
 * API error; the session redirects of `authenticatedFetch` still happen.
 */
export async function authenticatedJson<T>(
  path: string,
  init: RequestInit | undefined,
  isData: (value: unknown) => value is T,
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await authenticatedFetch(path, init);
  } catch (error: unknown) {
    unstable_rethrow(error);
    return failure(NETWORK_ERROR_STATUS, [DEFAULT_API_ERROR]);
  }

  return readResult(response, isData);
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

  return readResult(response, isData);
}

async function readResult<T>(response: Response, isData: (value: unknown) => value is T): Promise<ApiResult<T>> {
  const payload = await readJson(response);
  if (response.ok) {
    return isData(payload) ? { ok: true, data: payload } : failure(response.status, [DEFAULT_API_ERROR]);
  }

  return failure(response.status, errorCodesOf(response.status, payload), errorDetailsOf(response.status, payload));
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

// The backend error body is `ApiErrorResponse`: `message` is a list of error codes. A plain 500
// carries nothing the screen can act on, so it becomes the generic API error; any other status
// (a 503 MAIL_DELIVERY_FAILED) keeps the codes of its body.
function errorCodesOf(status: number, payload: unknown): string[] {
  if (status === INTERNAL_ERROR_STATUS || !isRecord(payload) || !Array.isArray(payload.message)) {
    return [DEFAULT_API_ERROR];
  }

  const codes = payload.message.filter((code): code is string => typeof code === 'string' && code.length > 0);
  return codes.length > 0 ? codes : [DEFAULT_API_ERROR];
}

// `details` carries the parameters of the codes (e.g. the current role on ROLE_VERSION_CONFLICT).
function errorDetailsOf(status: number, payload: unknown): unknown[] {
  if (status === INTERNAL_ERROR_STATUS || !isRecord(payload) || !Array.isArray(payload.details)) return [];
  return payload.details;
}

function failure(status: number, errors: string[], details: unknown[] = []): ApiFailure {
  return { ok: false, status, errors, details };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAuthenticatedUser(value: unknown): value is AuthenticatedUser {
  return (
    isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string' && typeof value.email === 'string'
  );
}

function isAccountDTO(value: unknown): value is AccountDTO {
  return isAuthenticatedUser(value) && (!('avatarUrl' in value) || typeof value.avatarUrl === 'string');
}

function isUserIdData(value: unknown): value is { userId: string } {
  return isRecord(value) && typeof value.userId === 'string';
}

function isSignInData(value: unknown): value is SignInData {
  return isRecord(value) && typeof value.accessToken === 'string' && isAuthenticatedUser(value.user);
}
