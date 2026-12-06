'use server';

import type { MyProfileDTO } from '@literaclubs/account';
import { getRememberMe, getSessionUser, setSessionCookie } from '@/shared/session/session';
import { decodeSessionToken } from '@/shared/session/session-token';
import { confirmEmailChangeRequest } from './auth-api.client';
import { fetchMyProfile, patchProfile, postEmailChange, postSessionToken, putPassword } from './profile-api.client';

export type ActionResult<T> = { ok: true; data: T } | { ok: false; errors: string[] };
export type ConfirmEmailChangeResult = { ok: true; signedIn: boolean } | { ok: false; errors: string[] };

export async function updateAboutAction(input: { name: string; bio: string }): Promise<ActionResult<MyProfileDTO>> {
  const previous = await getSessionUser();
  const result = await patchProfile({ section: 'about', name: input.name, bio: input.bio });
  if (!result.ok) return { ok: false, errors: result.errors };

  // The name lives in the JWT: a new name needs a new token (same expiry).
  if (previous !== null && previous.name !== result.data.name) await refreshSessionCookie();
  return { ok: true, data: result.data };
}

export async function updateLocationAction(input: {
  countryCode: string;
  city: string;
  languages: string[];
}): Promise<ActionResult<MyProfileDTO>> {
  const result = await patchProfile({
    section: 'location',
    countryCode: input.countryCode,
    city: input.city,
    languages: input.languages,
  });
  return result.ok ? { ok: true, data: result.data } : { ok: false, errors: result.errors };
}

/** Answers the same for a free and an in-use address: the screen never learns which. */
export async function requestEmailChangeAction(input: {
  newEmail: string;
  currentPassword: string;
}): Promise<ActionResult<null>> {
  const result = await postEmailChange({ newEmail: input.newEmail, currentPassword: input.currentPassword });
  return result.ok ? { ok: true, data: null } : { ok: false, errors: result.errors };
}

export async function changePasswordAction(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<ActionResult<MyProfileDTO | null>> {
  const changed = await putPassword({ currentPassword: input.currentPassword, newPassword: input.newPassword });
  if (!changed.ok) return { ok: false, errors: changed.errors };

  const profile = await fetchMyProfile();
  // The password is already changed: a failed re-read must not look like a failed change.
  return { ok: true, data: profile.ok ? profile.data : null };
}

/**
 * Public route: the link may be opened signed out or as another account. Only the session of the account
 * whose e-mail changed gets a new token; any other cookie stays untouched.
 */
export async function confirmEmailChangeAction(token: string): Promise<ConfirmEmailChangeResult> {
  const result = await confirmEmailChangeRequest(token);
  if (!result.ok) return { ok: false, errors: result.errors };

  const current = await getSessionUser();
  if (current === null || current.id !== result.data.userId) return { ok: true, signedIn: false };

  await refreshSessionCookie();
  return { ok: true, signedIn: true };
}

// A failed refresh is ignored: the old cookie still works until its own expiry.
async function refreshSessionCookie(): Promise<void> {
  const result = await postSessionToken();
  if (!result.ok) return;
  if (decodeSessionToken(result.data.accessToken) === null) return;

  await setSessionCookie(result.data.accessToken, await getRememberMe());
}
