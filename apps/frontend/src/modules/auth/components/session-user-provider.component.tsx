'use client';

import { createContext, type ReactNode } from 'react';
import type { AuthenticatedUser } from '@literaclubs/shared';

export const SessionUserContext = createContext<AuthenticatedUser | null>(null);

/** Makes the signed-in user (read on the server by the root layout) available to client components. */
export function SessionUserProvider({ user, children }: { user: AuthenticatedUser | null; children: ReactNode }) {
  return <SessionUserContext value={user}>{children}</SessionUserContext>;
}
