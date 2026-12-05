import { opensPanel, type PlatformPermission } from '@literaclubs/shared';

export const ADMIN_HOME_ROUTE = '/admin';

/** Where the proxy rewrites an `/admin` route the person cannot use: no route answers it, so the status is a real 404. */
export const ADMIN_HIDDEN_ROUTE = '/_admin-not-found';

export type AdminArea = { id: string; href: string; permission: PlatformPermission };

/**
 * The areas of the admin panel, in menu order, each with the permission it needs. The one table the proxy, the
 * layouts and the menu read, so a route and its menu item can never ask for different permissions.
 */
export const ADMIN_AREAS = [
  { id: 'roles', href: '/admin/roles', permission: 'roles.manage' },
] as const satisfies readonly AdminArea[];

export type AdminAreaId = (typeof ADMIN_AREAS)[number]['id'];

export function adminArea(id: AdminAreaId): AdminArea {
  return ADMIN_AREAS.find((area) => area.id === id)!;
}

export type AdminRouteAccess = { kind: 'allow' } | { kind: 'notFound' } | { kind: 'redirect'; href: string };

export function isAdminPath(pathname: string): boolean {
  return pathname === ADMIN_HOME_ROUTE || pathname.startsWith(`${ADMIN_HOME_ROUTE}/`);
}

/** Where `/admin` sends the person: the first area they can use, or null when there is none yet. */
export function firstAdminHref(permissions: readonly PlatformPermission[]): string | null {
  return ADMIN_AREAS.find((area) => permissions.includes(area.permission))?.href ?? null;
}

/**
 * What an `/admin` route answers before it renders: a 404 for someone who does not open the panel or lacks the
 * area's permission, a redirect from `/admin` to the first usable area, otherwise the page. A path that is no
 * area only needs the panel; the route itself answers its 404.
 */
export function adminRouteAccess(pathname: string, permissions: readonly PlatformPermission[]): AdminRouteAccess {
  if (!opensPanel(permissions)) return { kind: 'notFound' };
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === ADMIN_HOME_ROUTE) {
    const href = firstAdminHref(permissions);
    return href ? { kind: 'redirect', href } : { kind: 'allow' };
  }
  const area = ADMIN_AREAS.find(({ href }) => path === href || path.startsWith(`${href}/`));
  return area && !permissions.includes(area.permission) ? { kind: 'notFound' } : { kind: 'allow' };
}
