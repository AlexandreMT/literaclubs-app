import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { AccessProvider } from '../../components/access-provider.component';
import { Can } from '../../components/can.component';

test('Can renders children or the fallback', () => {
  render(
    <AccessProvider permissions={[]}>
      <Can permission="roles.manage" fallback={<p>não</p>}>
        <p>sim</p>
      </Can>
    </AccessProvider>,
  );
  expect(screen.getByText('não')).toBeTruthy();
  expect(screen.queryByText('sim')).toBeNull();
});

test('Can renders the children when the person holds the permission', () => {
  render(
    <AccessProvider permissions={['roles.manage']}>
      <Can permission="roles.manage" fallback={<p>não</p>}>
        <p>sim</p>
      </Can>
    </AccessProvider>,
  );
  expect(screen.getByText('sim')).toBeTruthy();
  expect(screen.queryByText('não')).toBeNull();
});

test('Can renders nothing without the permission and without a fallback', () => {
  const { container } = render(
    <Can permission="roles.manage">
      <p>sim</p>
    </Can>,
  );
  expect(container.innerHTML).toBe('');
});
