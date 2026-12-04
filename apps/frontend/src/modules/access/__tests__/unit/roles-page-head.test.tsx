import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import ptBR from '../../../../../messages/pt-BR.json';
import { RolesPageHead } from '../../components/roles-page-head.component';

const { pathname } = vi.hoisted(() => ({ pathname: vi.fn<() => string>() }));

vi.mock('next/navigation', () => ({ usePathname: pathname }));

beforeEach(() => {
  pathname.mockReset();
});

function currentTab(): string | undefined {
  render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <RolesPageHead />
    </NextIntlClientProvider>,
  );
  return (
    screen.getAllByRole('link').find((link) => link.getAttribute('aria-current') === 'page')?.textContent ?? undefined
  );
}

test.each([
  ['/admin/roles', 'Papéis'],
  ['/admin/roles/people', 'Pessoas da equipe'],
  ['/admin/roles/club-moderators', 'Moderação de clubes'],
  // Loading or error under a role's own pages: they belong to "Papéis".
  ['/admin/roles/moderator', 'Papéis'],
  ['/admin/roles/moderator/review', 'Papéis'],
])('without `current`, %s marks %s', (path, tab) => {
  pathname.mockReturnValue(path);
  expect(currentTab()).toBe(tab);
});
