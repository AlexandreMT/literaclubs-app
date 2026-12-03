'use client';

import { useTransition, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { signOutAction, useSessionUser } from '@/modules/auth';
import { SidebarMenu } from '@/shared/components/ui/sidebar-menu.component';
import { ShellProvider } from '@/shared/context/shell.context';
import { AdminShell } from '@/shared/template/admin-shell.component';
import { visibleAdminSections } from '../data/admin-navigation.constant';
import { useAccess } from '../data/use-can';

const ADMIN_HOME_ROUTE = '/admin';

/** The "Painel" badge next to the logo, as drawn in the mockup (`.adm-side__badge`). */
function AdminPanelBadge() {
  const t = useTranslations('admin');

  return (
    <span className="rounded-sm border border-border px-1.5 py-px text-[0.625rem] font-bold uppercase tracking-[0.18em] text-muted-foreground">
      {t('badge')}
    </span>
  );
}

/** Shown in place of the content while none of the person's permissions has an area in the panel yet. */
function AdminPanelEmptyState() {
  const t = useTranslations('admin.empty');

  return (
    <div className="surface-paper mx-auto max-w-2xl rounded-sm px-6 py-8 text-center">
      <h2 className="text-lg">{t('title')}</h2>
      <p className="mx-auto mt-1.5 max-w-120 text-sm text-muted-foreground">{t('description')}</p>
    </div>
  );
}

/**
 * The admin panel shell: the app's AdminShell with the panel menu, filtered by the permissions of the
 * person (from the `AccessProvider` the admin layout fills on the server).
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
        {sections.length > 0 ? children : <AdminPanelEmptyState />}
      </AdminShell>
    </ShellProvider>
  );
}
