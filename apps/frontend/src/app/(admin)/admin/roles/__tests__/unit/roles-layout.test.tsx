import { render, screen } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import type { PlatformPermission } from '@literaclubs/shared';
import { AccessUnavailableError } from '@/modules/access/data/access-api.client';
import RolesLayout from '../../layout';

const { myAccess } = vi.hoisted(() => ({
  myAccess: vi.fn<() => Promise<PlatformPermission[]>>(),
}));

vi.mock('@/modules/access/data/access-api.client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/access/data/access-api.client')>()),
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

test('/admin/roles is 404 without roles.manage', async () => {
  myAccess.mockResolvedValue(['metrics.view']);
  await expect(RolesLayout({ children: null })).rejects.toThrow('NEXT_NOT_FOUND');
});

test('/admin/roles renders with roles.manage', async () => {
  myAccess.mockResolvedValue(['roles.manage']);
  render(await RolesLayout({ children: <p>conteúdo</p> }));
  expect(screen.getByText('conteúdo')).toBeTruthy();
});

test('a failed read of the permissions reaches the error page instead of becoming a 404', async () => {
  myAccess.mockRejectedValue(new AccessUnavailableError(500));
  await expect(RolesLayout({ children: null })).rejects.toBeInstanceOf(AccessUnavailableError);
});
