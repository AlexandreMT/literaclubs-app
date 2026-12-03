'use client';

import { createContext, type ReactNode } from 'react';
import type { PlatformPermission } from '@literaclubs/shared';

export const AccessContext = createContext<readonly PlatformPermission[]>([]);

/** Makes the signed-in person's platform permissions (read on the server by the layout) available to client components. */
export function AccessProvider({
  permissions,
  children,
}: {
  permissions: readonly PlatformPermission[];
  children: ReactNode;
}) {
  return <AccessContext value={permissions}>{children}</AccessContext>;
}
