import type { ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { expect, test, vi } from 'vitest';
import { PLATFORM_PERMISSIONS, type PlatformPermission } from '@literaclubs/shared';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { PermissionGroups } from '../../components/permission-groups.component';

function withIntl(children: ReactNode) {
  return (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {children}
    </NextIntlClientProvider>
  );
}

function checkbox(name: RegExp) {
  return screen.getByRole('checkbox', { name });
}

// Radix renders a button with role="checkbox": the state is in aria-checked, never in `.checked`.
function stateOf(element: HTMLElement) {
  return [element.hasAttribute('disabled'), element.getAttribute('aria-checked')];
}

test('a locked permission is checked and disabled with "Travada"; an unavailable one is disabled', () => {
  render(
    withIntl(
      <PermissionGroups
        permissions={[...PLATFORM_PERMISSIONS]}
        original={[...PLATFORM_PERMISSIONS]}
        locked={['roles.manage']}
        unavailable={[]}
      />,
    ),
  );
  const roles = checkbox(/Gerenciar papéis e permissões/);
  expect(stateOf(roles)).toEqual([true, 'true']);
  expect(screen.getByText('Travada')).toBeTruthy();
  expect(screen.getByText(ptBR.access.draft.lockedNote)).toBeTruthy();
});

test('an unavailable permission is unchecked and disabled', () => {
  render(
    withIntl(
      <PermissionGroups
        permissions={[]}
        original={[]}
        locked={[]}
        unavailable={['roles.manage']}
        onToggle={() => {}}
      />,
    ),
  );
  expect(stateOf(checkbox(/Gerenciar papéis e permissões/))).toEqual([true, 'false']);
  expect(stateOf(checkbox(/Ver métricas da plataforma/))).toEqual([false, 'false']);
});

test('group header counts checked permissions', () => {
  render(
    withIntl(
      <PermissionGroups permissions={['reports.review', 'content.hide']} original={[]} locked={[]} unavailable={[]} />,
    ),
  );
  expect(screen.getByText('2 de 7')).toBeTruthy();
});

test('each permission shows its flag', () => {
  render(withIntl(<PermissionGroups permissions={[]} original={[]} locked={[]} unavailable={[]} />));
  const personal = checkbox(/Ver dados pessoais/).closest('li');
  const roles = checkbox(/Gerenciar papéis e permissões/).closest('li');
  expect(within(personal as HTMLElement).getByText('Dados pessoais')).toBeTruthy();
  expect(within(roles as HTMLElement).getByText('Crítica')).toBeTruthy();
});

test('ticking a box reports the permission', async () => {
  const onToggle = vi.fn<(permission: PlatformPermission) => void>();
  render(
    withIntl(<PermissionGroups permissions={[]} original={[]} locked={[]} unavailable={[]} onToggle={onToggle} />),
  );
  await userEvent.setup().click(checkbox(/Banir contas/));
  expect(onToggle).toHaveBeenCalledWith('account.ban');
});

test('without onToggle the list is read only', () => {
  render(withIntl(<PermissionGroups permissions={[]} original={[]} locked={[]} unavailable={[]} />));
  expect(checkbox(/Banir contas/).hasAttribute('disabled')).toBe(true);
});

test('without a margin, changed rows carry the added and removed tags', () => {
  render(
    withIntl(
      <PermissionGroups
        permissions={['account.ban']}
        original={['links.manage']}
        locked={[]}
        unavailable={[]}
        onToggle={() => {}}
      />,
    ),
  );
  expect(within(checkbox(/Banir contas/).closest('li') as HTMLElement).getByText('+ Adicionada')).toBeTruthy();
  expect(
    within(checkbox(/Gerenciar links verificados/).closest('li') as HTMLElement).getByText('− Removida'),
  ).toBeTruthy();
});

test('the margin writes the effect beside each permission, under "Efeito da mudança"', () => {
  render(
    withIntl(
      <PermissionGroups
        permissions={['account.ban']}
        original={[]}
        locked={[]}
        unavailable={[]}
        onToggle={() => {}}
        margin={(permission) => (permission === 'account.ban' ? <p>+4 pessoas</p> : null)}
      />,
    ),
  );
  expect(within(checkbox(/Banir contas/).closest('li') as HTMLElement).getByText('+4 pessoas')).toBeTruthy();
  expect(screen.getAllByText('Efeito da mudança').length).toBeGreaterThan(0);
  expect(screen.queryByText('+ Adicionada')).toBeNull();
});

test('a key this build does not know is not drawn and does not break the list', () => {
  const unknown = 'reports.escalate' as PlatformPermission;
  render(
    withIntl(
      <PermissionGroups
        permissions={['reports.review', unknown]}
        original={[unknown]}
        locked={[unknown]}
        unavailable={[]}
      />,
    ),
  );
  expect(screen.getByText('1 de 7')).toBeTruthy();
  expect(screen.getAllByRole('checkbox')).toHaveLength(PLATFORM_PERMISSIONS.length);
});
