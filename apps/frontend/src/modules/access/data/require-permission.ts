import 'server-only';

import { cache } from 'react';
import { notFound } from 'next/navigation';
import { opensPanel, type PlatformPermission } from '@literaclubs/shared';
import { fetchMyAccess } from './access-api.client';

/**
 * The signed-in person's platform permissions, read from the API once per request (React `cache`
 * lasts one server render) and never kept across requests. A failed read throws `AccessUnavailableError`.
 */
export const getMyAccess: () => Promise<PlatformPermission[]> = cache(fetchMyAccess);

/** For protected layouts and pages: without the permission the area answers 404, so its existence stays hidden. */
export async function requirePermission(permission: PlatformPermission): Promise<PlatformPermission[]> {
  const permissions = await getMyAccess();
  if (!permissions.includes(permission)) notFound();
  return permissions;
}

/** For the admin panel: someone without any platform permission does not open it, and gets a 404. */
export async function requirePanelAccess(): Promise<PlatformPermission[]> {
  const permissions = await getMyAccess();
  if (!opensPanel(permissions)) notFound();
  return permissions;
}
