import { beforeEach, expect, test, vi } from 'vitest';
import type { MyProfileDTO } from '@literaclubs/account';
import { confirmEmailChangeRequest } from '../../data/auth-api.client';
import {
  fetchMyProfile,
  patchProfile,
  postEmailChange,
  postSessionToken,
  putPassword,
} from '../../data/profile-api.client';
import {
  changePasswordAction,
  confirmEmailChangeAction,
  requestEmailChangeAction,
  updateAboutAction,
  updateLocationAction,
} from '../../data/profile.actions';
import { getRememberMe, getSessionUser, setSessionCookie } from '@/shared/session/session';

vi.mock('../../data/auth-api.client', () => ({ confirmEmailChangeRequest: vi.fn() }));
vi.mock('../../data/profile-api.client', () => ({
  fetchMyProfile: vi.fn(),
  patchProfile: vi.fn(),
  postEmailChange: vi.fn(),
  putPassword: vi.fn(),
  postSessionToken: vi.fn(),
}));
vi.mock('@/shared/session/session', () => ({
  getSessionUser: vi.fn(),
  getRememberMe: vi.fn(),
  setSessionCookie: vi.fn(),
}));

const mockConfirm = vi.mocked(confirmEmailChangeRequest);
const mockFetchProfile = vi.mocked(fetchMyProfile);
const mockPatch = vi.mocked(patchProfile);
const mockPostEmail = vi.mocked(postEmailChange);
const mockPutPassword = vi.mocked(putPassword);
const mockPostToken = vi.mocked(postSessionToken);
const mockGetUser = vi.mocked(getSessionUser);
const mockGetRemember = vi.mocked(getRememberMe);
const mockSetCookie = vi.mocked(setSessionCookie);

function tokenFor(sub: string): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: 'HS256' })}.${encode({ sub, name: 'Ana Souza', email: 'ana@exemplo.com', exp })}.sig`;
}

const profile: MyProfileDTO = {
  id: 'u-1',
  name: 'Ana Souza',
  email: 'ana@exemplo.com',
  bio: null,
  countryCode: null,
  city: null,
  languages: [],
  passwordChangedAt: '2026-01-01T00:00:00.000Z',
};
const session = { id: 'u-1', name: 'Ana Souza', email: 'ana@exemplo.com' };

beforeEach(() => {
  vi.resetAllMocks();
  mockGetUser.mockResolvedValue(session);
  mockGetRemember.mockResolvedValue(true);
});

test('updateAboutAction refreshes the cookie keeping the remember mode when the name changed', async () => {
  const token = tokenFor('u-1');
  mockPatch.mockResolvedValue({ ok: true, data: { ...profile, name: 'Ana Maria Souza' } });
  mockPostToken.mockResolvedValue({ ok: true, data: { accessToken: token } });

  const result = await updateAboutAction({ name: 'Ana Maria Souza', bio: '' });

  expect(result).toEqual({ ok: true, data: { ...profile, name: 'Ana Maria Souza' } });
  expect(mockPatch).toHaveBeenCalledWith({ section: 'about', name: 'Ana Maria Souza', bio: '' });
  expect(mockSetCookie).toHaveBeenCalledWith(token, true);

  mockGetRemember.mockResolvedValue(false);
  mockPatch.mockResolvedValue({ ok: true, data: { ...profile, name: 'Ana M Souza' } });
  await updateAboutAction({ name: 'Ana M Souza', bio: '' });
  expect(mockSetCookie).toHaveBeenLastCalledWith(token, false);
});

test('updateAboutAction leaves the cookie alone when the name is unchanged or the refresh fails', async () => {
  mockPatch.mockResolvedValue({ ok: true, data: { ...profile, bio: 'Leitora' } });
  expect((await updateAboutAction({ name: 'Ana Souza', bio: 'Leitora' })).ok).toBe(true);
  expect(mockPostToken).not.toHaveBeenCalled();

  mockPatch.mockResolvedValue({ ok: true, data: { ...profile, name: 'Ana Maria Souza' } });
  mockPostToken.mockResolvedValue({ ok: false, status: 401, errors: ['X'], details: [] });
  expect((await updateAboutAction({ name: 'Ana Maria Souza', bio: '' })).ok).toBe(true);
  mockPostToken.mockResolvedValue({ ok: true, data: { accessToken: 'not-a-jwt' } });
  expect((await updateAboutAction({ name: 'Ana Maria Souza', bio: '' })).ok).toBe(true);
  expect(mockSetCookie).not.toHaveBeenCalled();
});

test('updateAboutAction and updateLocationAction answer the error codes', async () => {
  mockPatch.mockResolvedValue({ ok: false, status: 400, errors: ['BIO_TOO_LONG'], details: [] });
  expect(await updateAboutAction({ name: 'Ana Souza', bio: 'x' })).toEqual({ ok: false, errors: ['BIO_TOO_LONG'] });
  expect(mockSetCookie).not.toHaveBeenCalled();

  expect(await updateLocationAction({ countryCode: 'BR', city: 'Recife', languages: ['pt'] })).toEqual({
    ok: false,
    errors: ['BIO_TOO_LONG'],
  });
  expect(mockPatch).toHaveBeenLastCalledWith({
    section: 'location',
    countryCode: 'BR',
    city: 'Recife',
    languages: ['pt'],
  });
});

test('requestEmailChangeAction answers ok with data null on 204 and the codes on failure', async () => {
  mockPostEmail.mockResolvedValue({ ok: true, data: null });
  expect(await requestEmailChangeAction({ newEmail: 'a@b.com', currentPassword: 'x' })).toEqual({
    ok: true,
    data: null,
  });

  mockPostEmail.mockResolvedValue({ ok: false, status: 400, errors: ['INVALID_CURRENT_PASSWORD'], details: [] });
  expect(await requestEmailChangeAction({ newEmail: 'a@b.com', currentPassword: 'x' })).toEqual({
    ok: false,
    errors: ['INVALID_CURRENT_PASSWORD'],
  });
});

test('changePasswordAction re-reads the profile after the change', async () => {
  mockPutPassword.mockResolvedValue({ ok: true, data: null });
  mockFetchProfile.mockResolvedValue({ ok: true, data: profile });
  expect(await changePasswordAction({ currentPassword: 'a', newPassword: 'b' })).toEqual({ ok: true, data: profile });

  mockPutPassword.mockResolvedValue({ ok: false, status: 400, errors: ['WEAK_PASSWORD'], details: [] });
  expect(await changePasswordAction({ currentPassword: 'a', newPassword: 'b' })).toEqual({
    ok: false,
    errors: ['WEAK_PASSWORD'],
  });
});

test('changePasswordAction answers ok with null data when only the re-read failed', async () => {
  mockPutPassword.mockResolvedValue({ ok: true, data: null });
  mockFetchProfile.mockResolvedValue({ ok: false, status: 500, errors: ['DEFAULT_API_ERROR'], details: [] });
  expect(await changePasswordAction({ currentPassword: 'a', newPassword: 'b' })).toEqual({ ok: true, data: null });
});

test('confirmEmailChangeAction refreshes only the same account’s session', async () => {
  const token = tokenFor('u-1');
  mockConfirm.mockResolvedValue({ ok: true, data: { userId: 'u-1' } });
  mockPostToken.mockResolvedValue({ ok: true, data: { accessToken: token } });

  expect(await confirmEmailChangeAction('link-token')).toEqual({ ok: true, signedIn: true });
  expect(mockSetCookie).toHaveBeenCalledWith(token, true);

  mockSetCookie.mockClear();
  mockPostToken.mockClear();
  mockGetUser.mockResolvedValue({ id: 'u-2', name: 'Bia Lima', email: 'bia@exemplo.com' });
  expect(await confirmEmailChangeAction('link-token')).toEqual({ ok: true, signedIn: false });
  expect(mockPostToken).not.toHaveBeenCalled();
  expect(mockSetCookie).not.toHaveBeenCalled();

  mockGetUser.mockResolvedValue(null);
  expect(await confirmEmailChangeAction('link-token')).toEqual({ ok: true, signedIn: false });
  expect(mockSetCookie).not.toHaveBeenCalled();
});

test('confirmEmailChangeAction answers the error codes on 400/409', async () => {
  mockConfirm.mockResolvedValue({ ok: false, status: 400, errors: ['EMAIL_CHANGE_LINK_INVALID'], details: [] });
  expect(await confirmEmailChangeAction('x')).toEqual({ ok: false, errors: ['EMAIL_CHANGE_LINK_INVALID'] });

  mockConfirm.mockResolvedValue({ ok: false, status: 409, errors: ['EMAIL_ALREADY_IN_USE'], details: [] });
  expect(await confirmEmailChangeAction('x')).toEqual({ ok: false, errors: ['EMAIL_ALREADY_IN_USE'] });
  expect(mockSetCookie).not.toHaveBeenCalled();
});
