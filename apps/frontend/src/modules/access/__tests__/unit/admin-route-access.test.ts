import { expect, test } from 'vitest';
import { ADMIN_NAVIGATION } from '../../data/admin-navigation.constant';
import { ADMIN_AREAS, adminRouteAccess, isAdminPath } from '../../data/admin-route-access.util';

test('without any platform permission every /admin route is a 404', () => {
  expect(adminRouteAccess('/admin', [])).toEqual({ kind: 'notFound' });
  expect(adminRouteAccess('/admin/roles/people', [])).toEqual({ kind: 'notFound' });
  expect(adminRouteAccess('/admin/nope', [])).toEqual({ kind: 'notFound' });
});

test('an area without its permission is a 404, even for someone who opens the panel', () => {
  expect(adminRouteAccess('/admin/roles', ['reports.review'])).toEqual({ kind: 'notFound' });
  expect(adminRouteAccess('/admin/roles/moderator/review', ['reports.review'])).toEqual({ kind: 'notFound' });
});

test('an area with its permission goes on to the page', () => {
  expect(adminRouteAccess('/admin/roles', ['roles.manage'])).toEqual({ kind: 'allow' });
  expect(adminRouteAccess('/admin/roles/people', ['roles.manage'])).toEqual({ kind: 'allow' });
});

test('/admin sends to the first area the person can use, or stays for the empty state', () => {
  expect(adminRouteAccess('/admin', ['roles.manage'])).toEqual({ kind: 'redirect', href: '/admin/roles' });
  expect(adminRouteAccess('/admin/', ['roles.manage'])).toEqual({ kind: 'redirect', href: '/admin/roles' });
  expect(adminRouteAccess('/admin', ['reports.review'])).toEqual({ kind: 'allow' });
});

test('a path that only starts like an area is not that area', () => {
  expect(adminRouteAccess('/admin/rolesx', ['reports.review'])).toEqual({ kind: 'allow' });
});

test('the admin paths are /admin and what is below it', () => {
  expect([isAdminPath('/admin'), isAdminPath('/admin/roles'), isAdminPath('/administrator'), isAdminPath('/')]).toEqual(
    [true, true, false, false],
  );
});

test('every menu item is an area, with the same permission', () => {
  const items = ADMIN_NAVIGATION.flatMap((section) => section.items);
  expect(items.map(({ href, permission }) => ({ href, permission }))).toEqual(
    ADMIN_AREAS.map(({ href, permission }) => ({ href, permission })),
  );
});
