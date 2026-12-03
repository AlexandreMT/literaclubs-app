import type { ReactNode } from 'react';
import type { PlatformPermission } from '@literaclubs/shared';
import { AccessProvider } from '@/modules/access';
import { AccessUnavailableError } from '@/modules/access/data/access-api.client';
import { getMyAccess } from '@/modules/access/data/require-permission';
import { PrivateShell } from './private-shell.component';

// The permissions are read per request from the API, so the group renders per request (blocking under Cache Components).
export const instant = false;

/** In the app, permissions that could not be read count as none: the app still opens, only without the panel link. */
async function readMyAccess(): Promise<PlatformPermission[]> {
  try {
    return await getMyAccess();
  } catch (error: unknown) {
    if (error instanceof AccessUnavailableError) return [];
    throw error;
  }
}

export default async function PrivateGroupLayout({ children }: { children: ReactNode }) {
  const permissions = await readMyAccess();

  return (
    <AccessProvider permissions={permissions}>
      <PrivateShell>{children}</PrivateShell>
    </AccessProvider>
  );
}
