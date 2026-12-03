import { beforeEach, expect, test, vi } from 'vitest';
import type { PlatformPermission } from '@literaclubs/shared';
import { AccessUnavailableError } from '../../data/access-api.client';
import { requirePanelAccess, requirePermission } from '../../data/require-permission';

const { myAccess } = vi.hoisted(() => ({ myAccess: vi.fn<() => Promise<PlatformPermission[]>>() }));

vi.mock('../../data/access-api.client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../data/access-api.client')>()),
  fetchMyAccess: myAccess,
}));

vi.mock('next/navigation', () => ({
  notFound: (): never => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));

beforeEach(() => {
  myAccess.mockReset();
});

test('requirePermission calls notFound without the permission', async () => {
  myAccess.mockResolvedValue(['metrics.view']);
  await expect(requirePermission('roles.manage')).rejects.toThrow('NEXT_NOT_FOUND');
});

test('requirePermission answers the permissions when the person holds it', async () => {
  myAccess.mockResolvedValue(['metrics.view', 'roles.manage']);
  await expect(requirePermission('roles.manage')).resolves.toEqual(['metrics.view', 'roles.manage']);
});

test('requirePanelAccess calls notFound without any platform permission', async () => {
  myAccess.mockResolvedValue([]);
  await expect(requirePanelAccess()).rejects.toThrow('NEXT_NOT_FOUND');
});

test('requirePanelAccess answers the permissions of someone who opens the panel', async () => {
  myAccess.mockResolvedValue(['metrics.view']);
  await expect(requirePanelAccess()).resolves.toEqual(['metrics.view']);
});

test('a failed read of the permissions bubbles up instead of becoming a 404', async () => {
  myAccess.mockRejectedValue(new AccessUnavailableError(500));
  await expect(requirePermission('roles.manage')).rejects.toBeInstanceOf(AccessUnavailableError);
});
