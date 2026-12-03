'use client';

import { useTransition, type ReactNode } from 'react';
import { LayoutDashboard, Shield } from 'lucide-react';
import { opensPanel } from '@literaclubs/shared';
import { useAccess } from '@/modules/access';
import { signOutAction, useSessionUser } from '@/modules/auth';
import { ShellProvider } from '@/shared/context/shell.context';
import { AdminShell, type AdminShellMenuItem } from '@/shared/template/admin-shell.component';
import { SidebarMenu, type SidebarMenuSection } from '@/shared/components/ui/sidebar-menu.component';

/**
 * Application navigation.
 *
 * Navigation routes are application STATE, so they are defined here in the
 * private shell — not in shared/. To change the menu (add items or sections, or
 * restructure it), edit NAVIGATION_SECTIONS below.
 * Every `href` must point to a route inside the (private) group. Labels are
 * message keys (`navigation.sections.*`, `navigation.items.*`) present in every
 * `messages/<locale>.json`.
 */
const NAVIGATION_SECTIONS: SidebarMenuSection[] = [
  {
    id: 'main',
    labelKey: 'navigation.sections.main',
    items: [
      {
        id: 'dashboard',
        labelKey: 'navigation.items.dashboard',
        href: '/dashboard',
        icon: LayoutDashboard,
        match: 'prefix',
      },
    ],
  },
];

const HOME_ROUTE = '/dashboard';

/** The user menu's link to the admin panel, for whoever opens it (any platform permission). */
const ADMIN_PANEL_MENU_ITEM: AdminShellMenuItem = { labelKey: 'shell.adminPanel', href: '/admin', icon: Shield };

export function PrivateShell({ children }: { children: ReactNode }) {
  const user = useSessionUser();
  const showsAdminPanel = opensPanel(useAccess());
  const [, startTransition] = useTransition();

  return (
    <ShellProvider defaultOpen>
      <AdminShell
        sidebar={<SidebarMenu sections={NAVIGATION_SECTIONS} homeHref={HOME_ROUTE} />}
        logoHref={HOME_ROUTE}
        userName={user?.name}
        userEmail={user?.email}
        extraMenuItems={showsAdminPanel ? [ADMIN_PANEL_MENU_ITEM] : []}
        onLogout={() => startTransition(() => signOutAction())}
      >
        {children}
      </AdminShell>
    </ShellProvider>
  );
}
