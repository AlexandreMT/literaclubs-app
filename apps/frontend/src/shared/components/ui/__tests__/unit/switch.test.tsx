import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { Switch } from '../../switch';

async function userClick(element: HTMLElement) {
  await userEvent.setup().click(element);
}

test('Switch toggles aria-checked and respects disabled', async () => {
  render(<Switch aria-label="x" />);
  await userClick(screen.getByRole('switch'));
  expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
  expect(screen.getByRole('switch').getAttribute('data-state')).toBe('checked');
});

test('a disabled switch does not change nor call back', async () => {
  const onCheckedChange = vi.fn<(checked: boolean) => void>();
  render(<Switch aria-label="x" disabled onCheckedChange={onCheckedChange} />);
  await userClick(screen.getByRole('switch'));
  expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false');
  expect(onCheckedChange).not.toHaveBeenCalled();
});

test('a controlled switch reports the new value and keeps the one it is given', async () => {
  const onCheckedChange = vi.fn<(checked: boolean) => void>();
  render(<Switch aria-label="x" checked onCheckedChange={onCheckedChange} />);
  await userClick(screen.getByRole('switch'));
  expect(onCheckedChange).toHaveBeenCalledWith(false);
  expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
});
