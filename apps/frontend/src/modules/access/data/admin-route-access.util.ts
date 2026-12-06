import { opensPanel, type PlatformPermission } from '@literaclubs/shared';
import { HOME_ROUTE } from '@/modules/account/data/auth.constant';

export const ADMIN_HOME_ROUTE = '/admin';

/** Where the proxy rewrites an `/admin` route the person cannot use: no route answers it, so the status is a real 404. */
export const ADMIN_HIDDEN_ROUTE = '/_admin-not-found';

export type AdminAreaMatch = 'exact' | 'prefix';
export type AdminArea = { id: string; href: string; permission: PlatformPermission; match: AdminAreaMatch };

/**
 * The areas of the admin panel, in menu order, each with the permission it needs. The one table the proxy, the
 * layouts, the admin page and the menu read, so a route and its menu item can never ask for different permissions.
 */
export const ADMIN_AREAS = [
  { id: 'dashboard', href: '/admin', permission: 'metrics.view', match: 'exact' },
  { id: 'roles', href: '/admin/roles', permission: 'roles.manage', match: 'prefix' },
] as const satisfies readonly AdminArea[];

export type AdminAreaId = (typeof ADMIN_AREAS)[number]['id'];

export function adminArea(id: AdminAreaId): AdminArea {
  return ADMIN_AREAS.find((area) => area.id === id)!;
}

export type AdminRouteAccess = { kind: 'allow' } | { kind: 'notFound' } | { kind: 'redirect'; href: string };

export function isAdminPath(pathname: string): boolean {
  return pathname === ADMIN_HOME_ROUTE || pathname.startsWith(`${ADMIN_HOME_ROUTE}/`);
}

export function matchesArea(path: string, area: AdminArea): boolean {
  if (area.match === 'exact') return path === area.href;
  return path === area.href || path.startsWith(`${area.href}/`);
}

/** Where `/admin` sends the person: the first area they can use, or null when there is none yet. */
export function firstAdminHref(permissions: readonly PlatformPermission[]): string | null {
  return ADMIN_AREAS.find((area) => permissions.includes(area.permission))?.href ?? null;
}

/**
 * Destination right after signing in (or when visiting `/sign-in` / `/sign-up` already signed in):
 * accounts with any platform permission go straight to their first usable admin area (or `/admin` for the
 * empty state); readers and failed permission lookups land on the public home (`/`).
 */
export function postAuthRoute(permissions: readonly PlatformPermission[] | null): string {
  if (permissions !== null && opensPanel(permissions)) {
    return firstAdminHref(permissions) ?? ADMIN_HOME_ROUTE;
  }
  return HOME_ROUTE;
}

/**
 * What an `/admin` route answers before it renders: a 404 for someone who does not open the panel or lacks the
 * area's permission, a redirect from `/admin` to the first usable area when it is not `/admin` itself,
 * otherwise the page. A path that is no area only needs the panel; the route itself answers its 404.
 */
export function adminRouteAccess(pathname: string, permissions: readonly PlatformPermission[]): AdminRouteAccess {
  if (!opensPanel(permissions)) return { kind: 'notFound' };
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === ADMIN_HOME_ROUTE) {
    const href = firstAdminHref(permissions);
    return href !== null && href !== ADMIN_HOME_ROUTE ? { kind: 'redirect', href } : { kind: 'allow' };
  }
  const area = ADMIN_AREAS.find((entry) => matchesArea(path, entry));
  return area && !permissions.includes(area.permission) ? { kind: 'notFound' } : { kind: 'allow' };
}
