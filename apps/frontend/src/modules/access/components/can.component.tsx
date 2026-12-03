'use client';

import type { ReactNode } from 'react';
import type { PlatformPermission } from '@literaclubs/shared';
import { useCan } from '../data/use-can';

/** Shows the children to someone who holds the permission, otherwise the fallback (nothing by default). */
export function Can({
  permission,
  children,
  fallback = null,
}: {
  permission: PlatformPermission;
  children: ReactNode;
  fallback?: ReactNode;
}): ReactNode {
  return useCan(permission) ? children : fallback;
}
