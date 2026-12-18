import 'server-only';

import { AppLocale, type AppLocaleCode, type AuthenticatedUser } from '@literaclubs/shared';
import type { AccountDTO } from '@literaclubs/account';
import { postPublicJson, type ApiResult } from '@/shared/api/authenticated-api.client';

export type SignInData = { accessToken: string; user: AuthenticatedUser & { locale: AppLocaleCode } };

export async function signUpRequest(body: {
  name: string;
  email: string;
  password: string;
}): Promise<ApiResult<AccountDTO>> {
  return postPublicJson('/auth/sign-up', body, isAccountDTO);
}

export async function signInRequest(body: { email: string; password: string }): Promise<ApiResult<SignInData>> {
  return postPublicJson('/auth/sign-in', body, isSignInData);
}

/** Public: the link in the e-mail carries the token; no session needed. */
export async function confirmEmailChangeRequest(token: string): Promise<ApiResult<{ userId: string }>> {
  return postPublicJson('/auth/email-change/confirm', { token }, isUserIdData);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAuthenticatedUser(value: unknown): value is AuthenticatedUser {
  return (
    isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string' && typeof value.email === 'string'
  );
}

function isSignInUser(value: unknown): value is AuthenticatedUser & { locale: AppLocaleCode } {
  return (
    isAuthenticatedUser(value) &&
    'locale' in value &&
    typeof value.locale === 'string' &&
    AppLocale.tryCreate(value.locale).isOk
  );
}

function isAccountDTO(value: unknown): value is AccountDTO {
  return isSignInUser(value) && (!('avatarUrl' in value) || typeof value.avatarUrl === 'string');
}

function isUserIdData(value: unknown): value is { userId: string } {
  return isRecord(value) && typeof value.userId === 'string';
}

function isSignInData(value: unknown): value is SignInData {
  return isRecord(value) && typeof value.accessToken === 'string' && isSignInUser(value.user);
}
