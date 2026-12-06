import 'server-only';

import type { MyProfileDTO } from '@literaclubs/account';
import { authenticatedJson, type ApiResult } from '@/shared/api/authenticated-api.client';

export type AboutRequest = { section: 'about'; name: string; bio: string };
export type LocationRequest = { section: 'location'; countryCode: string; city: string; languages: string[] };

// A 401 on any of these follows `authenticatedFetch`: it redirects to /sign-out, which clears the cookie.

export function fetchMyProfile(): Promise<ApiResult<MyProfileDTO>> {
  return authenticatedJson('/me/profile', undefined, isMyProfile);
}

export function patchProfile(body: AboutRequest | LocationRequest): Promise<ApiResult<MyProfileDTO>> {
  return authenticatedJson('/me/profile', jsonRequest('PATCH', body), isMyProfile);
}

export function postEmailChange(body: { newEmail: string; currentPassword: string }): Promise<ApiResult<null>> {
  return emptyAnswer('/me/email-change', jsonRequest('POST', body));
}

export function putPassword(body: { currentPassword: string; newPassword: string }): Promise<ApiResult<null>> {
  return emptyAnswer('/me/password', jsonRequest('PUT', body));
}

/** A fresh JWT with the same expiry, carrying the current name and e-mail. */
export function postSessionToken(): Promise<ApiResult<{ accessToken: string }>> {
  return authenticatedJson('/auth/token', { method: 'POST', headers: { Accept: 'application/json' } }, isAccessToken);
}

// A 204 has no body: `readResult` reads it as `undefined`, which becomes `null` here.
async function emptyAnswer(path: string, init: RequestInit): Promise<ApiResult<null>> {
  const result = await authenticatedJson(path, init, isEmpty);
  return result.ok ? { ok: true, data: null } : result;
}

function jsonRequest(method: 'POST' | 'PUT' | 'PATCH', body: object): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  };
}

function isEmpty(value: unknown): value is undefined {
  return value === undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAccessToken(value: unknown): value is { accessToken: string } {
  return isRecord(value) && typeof value.accessToken === 'string';
}

function isMyProfile(value: unknown): value is MyProfileDTO {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.email === 'string' &&
    (value.bio === null || typeof value.bio === 'string') &&
    (value.countryCode === null || typeof value.countryCode === 'string') &&
    (value.city === null || typeof value.city === 'string') &&
    Array.isArray(value.languages) &&
    value.languages.every((language) => typeof language === 'string') &&
    (value.passwordChangedAt === null || typeof value.passwordChangedAt === 'string')
  );
}
