import 'server-only';

import { TimeZone } from '@literaclubs/shared';
import { cookies } from 'next/headers';
import { redirect, unstable_rethrow } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { SIGN_IN_ROUTE, SIGN_OUT_ROUTE } from '../routes.constant';
import { getSessionToken } from '../session/session';
import { DEFAULT_API_ERROR, TIME_ZONE_COOKIE, TIME_ZONE_HEADER } from './api.constant';
import { apiUrl } from './api-url';

export type ApiFailure = { ok: false; status: number; errors: string[]; details: unknown[] };
export type ApiResult<T> = { ok: true; data: T } | ApiFailure;

const NETWORK_ERROR_STATUS = 0;
const INTERNAL_ERROR_STATUS = 500;
const UNAUTHORIZED_STATUS = 401;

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
  await attachTimeZoneHeader(headers);
  await attachLocaleHeader(headers);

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

/**
 * Calls the backend for a page anyone may open: `Authorization` is added only when a session cookie
 * exists, so the answer can differ for a signed-in person. It never redirects, not even on a 401
 * (a stale token reads as a failed answer, and the public page still renders).
 */
export async function optionalAuthenticatedJson<T>(
  path: string,
  init: RequestInit | undefined,
  isData: (value: unknown) => value is T,
): Promise<ApiResult<T>> {
  const headers = new Headers(init?.headers);
  const token = await getSessionToken();
  if (token !== null) headers.set('Authorization', `Bearer ${token}`);
  await attachTimeZoneHeader(headers);
  await attachLocaleHeader(headers);

  let response: Response;
  try {
    response = await fetch(apiUrl(path), { ...init, headers });
  } catch {
    return failure(NETWORK_ERROR_STATUS, [DEFAULT_API_ERROR]);
  }

  return readResult(response, isData);
}

/** Public JSON POST helper (no session header), sharing the backend error-code parsing contract. */
export async function postPublicJson<T>(
  path: string,
  body: object,
  isData: (value: unknown) => value is T,
): Promise<ApiResult<T>> {
  const headers = new Headers({ 'Content-Type': 'application/json', Accept: 'application/json' });
  await attachTimeZoneHeader(headers);
  await attachLocaleHeader(headers);
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      method: 'POST',
      headers,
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

function decodeCookieValue(raw: string): string {
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

async function readTimeZoneCookie(): Promise<string | undefined> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(TIME_ZONE_COOKIE)?.value;
    if (!raw) return undefined;
    const decoded = decodeCookieValue(raw);
    const parsed = TimeZone.tryCreate(decoded);
    return parsed.isOk ? parsed.instance.value : undefined;
  } catch {
    return undefined;
  }
}

async function attachTimeZoneHeader(headers: Headers): Promise<void> {
  if (headers.has(TIME_ZONE_HEADER)) return;
  const timeZone = await readTimeZoneCookie();
  if (timeZone === undefined) return;
  try {
    headers.set(TIME_ZONE_HEADER, timeZone);
  } catch {
    // Fail open: ignore invalid header values from untrusted client cookies.
  }
}

async function attachLocaleHeader(headers: Headers): Promise<void> {
  if (headers.has('Accept-Language')) return;
  try {
    const locale = await getLocale();
    if (locale) headers.set('Accept-Language', locale);
  } catch {
    // Fail open outside a Next.js request context.
  }
}
