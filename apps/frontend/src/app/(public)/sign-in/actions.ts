'use server';

import { fetchPlatformPermissions } from '@/modules/access/data/access-proxy-api.client';
import { postAuthRoute } from '@/modules/access/data/admin-route-access.util';
import type { SignInActionResult } from '@/modules/account';
import { establishSession } from '@/modules/account/data/establish-session';

/**
 * Composes `account` session establishment with `access` post-auth routing strictly on the server;
 * the JWT never reaches browser code.
 */
export async function signInAndResolveRouteAction(input: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<SignInActionResult> {
  const session = await establishSession(input);
  if (!session.ok) return { ok: false, errors: session.errors };

  const permissions = await fetchPlatformPermissions(session.token);
  return { ok: true, redirectTo: postAuthRoute(permissions) };
}
