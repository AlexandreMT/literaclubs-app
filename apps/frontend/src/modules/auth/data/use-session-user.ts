'use client';

import { use } from 'react';
import type { AuthenticatedUser } from '@literaclubs/shared';
import { SessionUserContext } from '../components/session-user-provider.component';

/** The signed-in user, or null outside a session (public pages). */
export function useSessionUser(): AuthenticatedUser | null {
  return use(SessionUserContext);
}
