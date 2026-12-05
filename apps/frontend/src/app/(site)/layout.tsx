import type { ReactNode } from 'react';
import { signOutAction } from '@/modules/auth';
import { getSessionUser } from '@/modules/auth/data/session';
import { SiteFooter, SiteHeader } from '@/shared/template';

/** Chrome of the public site: header, content and footer. */
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();

  return (
    <>
      <SiteHeader isSignedIn={user !== null} signOutAction={signOutAction} />
      <main>{children}</main>
      <SiteFooter />
    </>
  );
}
