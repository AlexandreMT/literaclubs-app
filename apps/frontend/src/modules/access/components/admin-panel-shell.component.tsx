'use client';

import { useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { SidebarMenu } from '@/shared/components/ui/sidebar-menu.component';
import { ShellProvider } from '@/shared/context/shell.context';
import { AppLogo } from '@/shared/components/branding/app-logo.component';
import { AdminShell, type AdminShellMenuItem } from '@/shared/template/admin-shell.component';
import { HOME_ROUTE } from '@/shared/routes.constant';
import { useSessionUser } from '@/shared/session';
import { visibleAdminSections } from '../data/admin-navigation.constant';
import { ADMIN_HOME_ROUTE } from '../data/admin-route-access.util';
import { useAccess } from '../data/use-can';

/** The "Painel" badge next to the logo, as drawn in the mockup (`.adm-side__badge`). */
function AdminPanelBadge() {
  const t = useTranslations('admin');

  return (
    <span className="rounded-sm border border-border px-1.5 py-px text-[0.625rem] font-bold uppercase tracking-[0.18em] text-muted-foreground">
      {t('badge')}
    </span>
  );
}

const BACK_TO_SITE_MENU_ITEM: AdminShellMenuItem = {
  labelKey: 'admin.backToSite',
  href: HOME_ROUTE,
  icon: ArrowLeft,
};

/** The logo and badge in the top bar, for a panel with no menu item yet (no empty sidebar). */
function AdminPanelBrand() {
  return (
    <div className="flex items-center gap-2">
      <Link
        href={ADMIN_HOME_ROUTE}
        className="cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <AppLogo size="md" showText priority />
      </Link>
      <AdminPanelBadge />
    </div>
  );
}

/**
 * The admin panel shell: the app's AdminShell with the panel menu, filtered by the permissions of the
 * person (from the `AccessProvider` the admin layout fills on the server). The content is always the page's own,
 * so a route the person cannot use answers its 404; only `/admin` itself shows the empty state. With no item to
 * show, there is no sidebar: the logo moves to the top bar. The user menu leads back to the site. Sign-out is the
 * `account` Server Action the app layout passes in, so `access` does not import `account`.
 */
export function AdminPanelShell({
  children,
  signOutAction,
}: {
  children: ReactNode;
  signOutAction: () => Promise<never>;
}) {
  const user = useSessionUser();
  const sections = visibleAdminSections(useAccess());
  const [, startTransition] = useTransition();

  return (
    <ShellProvider defaultOpen>
      <AdminShell
        sidebar={
          sections.length > 0 ? (
            <SidebarMenu sections={sections} homeHref={ADMIN_HOME_ROUTE} logoBadge={<AdminPanelBadge />} />
          ) : undefined
        }
        brand={<AdminPanelBrand />}
        extraMenuItems={[BACK_TO_SITE_MENU_ITEM]}
        logoHref={ADMIN_HOME_ROUTE}
        userName={user?.name}
        userEmail={user?.email}
        onLogout={() => startTransition(() => signOutAction())}
      >
        {children}
      </AdminShell>
    </ShellProvider>
  );
}
