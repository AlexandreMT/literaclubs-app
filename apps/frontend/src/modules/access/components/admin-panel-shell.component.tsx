'use client';

import { useTransition, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { signOutAction, useSessionUser } from '@/modules/auth';
import { SidebarMenu } from '@/shared/components/ui/sidebar-menu.component';
import { ShellProvider } from '@/shared/context/shell.context';
import { AdminShell } from '@/shared/template/admin-shell.component';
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

/**
 * The admin panel shell: the app's AdminShell with the panel menu, filtered by the permissions of the
 * person (from the `AccessProvider` the admin layout fills on the server). The content is always the page's own,
 * so a route the person cannot use answers its 404; only `/admin` itself shows the empty state.
 */
export function AdminPanelShell({ children }: { children: ReactNode }) {
  const user = useSessionUser();
  const sections = visibleAdminSections(useAccess());
  const [, startTransition] = useTransition();

  return (
    <ShellProvider defaultOpen>
      <AdminShell
        sidebar={<SidebarMenu sections={sections} homeHref={ADMIN_HOME_ROUTE} logoBadge={<AdminPanelBadge />} />}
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
