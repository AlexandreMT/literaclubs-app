import type { ReactNode } from 'react';
import { opensPanel } from '@literaclubs/shared';
import { fetchPlatformPermissions } from '@/modules/access/data/access-proxy-api.client';
import { ADMIN_HOME_ROUTE } from '@/modules/access/data/admin-route-access.util';
import { signOutAction } from '@/modules/account';
import { getSessionToken } from '@/modules/account/data/session';
import { SiteFooter, SiteHeader } from '@/shared/template';

// The session is read per request to choose the header's actions, so the group renders per request (blocking under Cache Components).
export const instant = false;

/** Chrome of the public site: header, content and footer. */
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const token = await getSessionToken();
  const permissions = token !== null ? await fetchPlatformPermissions(token) : null;
  const adminPanelHref = permissions !== null && opensPanel(permissions) ? ADMIN_HOME_ROUTE : undefined;

  return (
    <>
      <SiteHeader isSignedIn={token !== null} adminPanelHref={adminPanelHref} signOutAction={signOutAction} />
      <main>{children}</main>
      <SiteFooter />
    </>
  );
}
