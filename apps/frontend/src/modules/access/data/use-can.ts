'use client';

import { use } from 'react';
import type { PlatformPermission } from '@literaclubs/shared';
import { AccessContext } from '../components/access-provider.component';

/** The signed-in person's platform permissions; none outside an `AccessProvider`. */
export function useAccess(): readonly PlatformPermission[] {
  return use(AccessContext);
}

/**
 * Whether the signed-in person holds the permission. It only shapes what the screen shows:
 * the API checks the permission again on every call.
 */
export function useCan(permission: PlatformPermission): boolean {
  return useAccess().includes(permission);
}
