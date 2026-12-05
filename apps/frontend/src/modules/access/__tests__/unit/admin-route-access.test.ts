import { expect, test } from 'vitest';
import { ADMIN_NAVIGATION } from '../../data/admin-navigation.constant';
import {
  ADMIN_AREAS,
  adminArea,
  adminRouteAccess,
  firstAdminHref,
  isAdminPath,
  matchesArea,
  postAuthRoute,
} from '../../data/admin-route-access.util';

test('matchesArea distinguishes exact and prefix areas', () => {
  const dashboard = adminArea('dashboard');
  const roles = adminArea('roles');

  expect(matchesArea('/admin', dashboard)).toBe(true);
  expect(matchesArea('/admin/roles', dashboard)).toBe(false);
  expect(matchesArea('/admin/roles', roles)).toBe(true);
  expect(matchesArea('/admin/roles/people', roles)).toBe(true);
  expect(matchesArea('/admin/rolesx', roles)).toBe(false);
});

test('without any platform permission every /admin route is a 404', () => {
  expect(adminRouteAccess('/admin', [])).toEqual({ kind: 'notFound' });
  expect(adminRouteAccess('/admin/roles', [])).toEqual({ kind: 'notFound' });
  expect(adminRouteAccess('/admin/roles/people', [])).toEqual({ kind: 'notFound' });
  expect(adminRouteAccess('/admin/nope', [])).toEqual({ kind: 'notFound' });
});

test('an area without its permission is a 404, even for someone who opens the panel', () => {
  expect(adminRouteAccess('/admin/roles', ['metrics.view'])).toEqual({ kind: 'notFound' });
  expect(adminRouteAccess('/admin/roles/people', ['metrics.view'])).toEqual({ kind: 'notFound' });
  expect(adminRouteAccess('/admin/roles', ['reports.review'])).toEqual({ kind: 'notFound' });
  expect(adminRouteAccess('/admin/roles/moderator/review', ['reports.review'])).toEqual({ kind: 'notFound' });
});

test('an area with its permission goes on to the page', () => {
  expect(adminRouteAccess('/admin', ['metrics.view', 'roles.manage'])).toEqual({ kind: 'allow' });
  expect(adminRouteAccess('/admin/', ['metrics.view', 'roles.manage'])).toEqual({ kind: 'allow' });
  expect(adminRouteAccess('/admin', ['metrics.view'])).toEqual({ kind: 'allow' });
  expect(adminRouteAccess('/admin/roles', ['roles.manage'])).toEqual({ kind: 'allow' });
  expect(adminRouteAccess('/admin/roles/people', ['roles.manage'])).toEqual({ kind: 'allow' });
});

test('/admin redirects to the first area when lacking metrics.view, or allows the empty state', () => {
  expect(adminRouteAccess('/admin', ['roles.manage'])).toEqual({ kind: 'redirect', href: '/admin/roles' });
  expect(adminRouteAccess('/admin/', ['roles.manage'])).toEqual({ kind: 'redirect', href: '/admin/roles' });
  expect(adminRouteAccess('/admin', ['reports.review'])).toEqual({ kind: 'allow' });
});

test('a path that only starts like an area is not that area', () => {
  expect(adminRouteAccess('/admin/rolesx', ['reports.review'])).toEqual({ kind: 'allow' });
  expect(adminRouteAccess('/admin/nope', ['metrics.view'])).toEqual({ kind: 'allow' });
});

test('firstAdminHref returns the first usable area in menu order or null', () => {
  expect(firstAdminHref(['metrics.view', 'roles.manage'])).toBe('/admin');
  expect(firstAdminHref(['metrics.view'])).toBe('/admin');
  expect(firstAdminHref(['roles.manage'])).toBe('/admin/roles');
  expect(firstAdminHref(['reports.review'])).toBeNull();
  expect(firstAdminHref([])).toBeNull();
});

test('postAuthRoute covers all permission profiles and API failures', () => {
  expect(postAuthRoute([])).toBe('/');
  expect(postAuthRoute(['metrics.view', 'roles.manage'])).toBe('/admin');
  expect(postAuthRoute(['metrics.view'])).toBe('/admin');
  expect(postAuthRoute(['roles.manage'])).toBe('/admin/roles');
  expect(postAuthRoute(['reports.review'])).toBe('/admin');
  expect(postAuthRoute(null)).toBe('/');
});

test('the admin paths are /admin and what is below it', () => {
  expect([isAdminPath('/admin'), isAdminPath('/admin/roles'), isAdminPath('/administrator'), isAdminPath('/')]).toEqual(
    [true, true, false, false],
  );
});

test('every menu item is an area, with the same permission and match mode', () => {
  const items = ADMIN_NAVIGATION.flatMap((section) => section.items);
  expect(items.map(({ href, permission, match }) => ({ href, permission, match }))).toEqual(
    ADMIN_AREAS.map(({ href, permission, match }) => ({ href, permission, match })),
  );
});
