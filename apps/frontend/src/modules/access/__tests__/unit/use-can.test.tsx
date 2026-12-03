import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { expect, test } from 'vitest';
import type { PlatformPermission } from '@literaclubs/shared';
import { AccessProvider } from '../../components/access-provider.component';
import { useAccess, useCan } from '../../data/use-can';

function provider(permissions: readonly PlatformPermission[]) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <AccessProvider permissions={permissions}>{children}</AccessProvider>;
  };
}

test('useCan answers by permission inside the provider and false outside', () => {
  const inside = renderHook(() => useCan('metrics.view'), { wrapper: provider(['metrics.view']) });
  expect(inside.result.current).toBe(true);
  expect(renderHook(() => useCan('roles.manage'), { wrapper: provider(['metrics.view']) }).result.current).toBe(false);
  expect(renderHook(() => useCan('metrics.view')).result.current).toBe(false);
});

test('useAccess gives the provided permissions, and none outside the provider', () => {
  const permissions: PlatformPermission[] = ['metrics.view', 'audit.view'];
  expect(renderHook(() => useAccess(), { wrapper: provider(permissions) }).result.current).toEqual(permissions);
  expect(renderHook(() => useAccess()).result.current).toEqual([]);
});
