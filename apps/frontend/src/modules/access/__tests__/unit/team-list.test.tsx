import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { TeamMemberDTO, UnassignRoleOutput } from '@literaclubs/access';
import type { ConfirmationRequest } from '../../data/access-api.client';
import type { ActionResult } from '../../data/access.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { TeamList } from '../../components/team-list.component';
import { allRoles, HELENA_ID, helena, JOANA_ID, joana, MODERATOR_KEYS, tomas } from '../mock/team.mock';

const { unassignRoleAction, router, toast } = vi.hoisted(() => ({
  unassignRoleAction:
    vi.fn<
      (
        accountId: string,
        roleRef: string,
        confirmation: ConfirmationRequest,
      ) => Promise<ActionResult<UnassignRoleOutput>>
    >(),
  router: { replace: vi.fn<(href: string) => void>(), refresh: vi.fn<() => void>() },
  toast: vi.fn<(message: string) => void>(),
}));

vi.mock('@/modules/access/data/access.actions', () => ({
  unassignRoleAction,
  lookUpAccountAction: vi.fn(),
  assignRolesAction: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  unassignRoleAction.mockReset();
  router.replace.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

function renderTeam(team: TeamMemberDTO[], search = '') {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <TeamList team={team} roles={allRoles} search={search} currentAccountId={HELENA_ID} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const row = (name: string) => {
  const item = screen.getByText(name).closest('li');
  if (!item) throw new Error(`no row for ${name}`);
  return item;
};

test('P1: each person with initials, "Você", e-mail and the roles with when and by whom', () => {
  renderTeam([helena, joana, tomas]);
  expect(screen.getByText('3 pessoas')).toBeTruthy();
  expect(within(row('Helena Duarte')).getByText('Você')).toBeTruthy();
  expect(within(row('Helena Duarte')).getByText('HD')).toBeTruthy();
  expect(within(row('Joana Bastos')).queryByText('Você')).toBeNull();
  expect(screen.getByText('joana.bastos@literaclubs.com.br')).toBeTruthy();
  expect(screen.getByText('12 de mar. de 2026 · por Tomás Ribeiro')).toBeTruthy();
  expect(within(row('Tomás Ribeiro')).getAllByText('9 de jan. de 2026 · por Sistema')).toHaveLength(2);
});

test('a locked role shows the lock and its reason instead of the "x"', () => {
  renderTeam([helena, joana, tomas]);
  expect(screen.queryByRole('button', { name: 'Remover Super admin de Helena Duarte' })).toBeNull();
  expect(
    screen.getByText('Você não pode remover o próprio Super admin. Outra pessoa com Super admin pode.'),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Remover Super admin de Tomás Ribeiro' })).toBeNull();
  expect(
    screen.getByText(
      'Única pessoa com Super admin. Sem ela, ninguém abre esta área. Atribua Super admin a outra pessoa antes.',
    ),
  ).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Remover Operações de Tomás Ribeiro' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Remover Moderação de Joana Bastos' })).toBeTruthy();
});

test('"Remover um papel": the effect, then the removal with the confirmation', async () => {
  unassignRoleAction.mockResolvedValue({
    ok: true,
    data: { accountId: JOANA_ID, lostPermissions: [...MODERATOR_KEYS], opensPanel: false },
  });
  const user = renderTeam([helena, joana]);
  await user.click(screen.getByRole('button', { name: 'Remover Moderação de Joana Bastos' }));
  const dialog = screen.getByRole('alertdialog', { name: 'Remover Moderação de Joana Bastos?' });
  expect(
    within(dialog).getByText(
      'Joana perde as 6 permissões de Moderação e deixa de abrir o painel, porque não tem outro papel.',
    ),
  ).toBeTruthy();

  await user.click(within(dialog).getByRole('button', { name: 'Remover papel' }));
  expect(unassignRoleAction).toHaveBeenCalledWith(JOANA_ID, 'moderator', { confirmed: true });
  expect(toast).toHaveBeenCalledWith('Papel Moderação removido de Joana Bastos.');
  expect(router.refresh).toHaveBeenCalled();
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

test('removing a role another role covers says nothing is lost', async () => {
  const user = renderTeam([tomas]);
  await user.click(screen.getByRole('button', { name: 'Remover Operações de Tomás Ribeiro' }));
  expect(
    screen.getByText('Tomás não perde nenhuma permissão: outro papel já dá tudo o que Operações dá.'),
  ).toBeTruthy();
});

test('a refused removal shows the translated code and keeps the dialog', async () => {
  unassignRoleAction.mockResolvedValue({ ok: false, errors: ['LAST_SUPER_ADMIN'], details: [] });
  const user = renderTeam([joana]);
  await user.click(screen.getByRole('button', { name: 'Remover Moderação de Joana Bastos' }));
  await user.click(screen.getByRole('button', { name: 'Remover papel' }));
  expect(await screen.findByText(ptBR.errors.LAST_SUPER_ADMIN)).toBeTruthy();
  expect(screen.getByRole('alertdialog')).toBeTruthy();
  expect(router.refresh).not.toHaveBeenCalled();
});

test('the search goes to the address after the person stops typing', async () => {
  const user = renderTeam([helena, joana]);
  await user.type(screen.getByRole('searchbox', { name: 'Buscar por nome ou e-mail' }), 'jo');
  expect(router.replace).not.toHaveBeenCalled();
  await waitFor(() => expect(router.replace).toHaveBeenCalledTimes(1));
  expect(router.replace).toHaveBeenCalledWith('/admin/roles/people?search=jo', { scroll: false });
});

test('"Busca sem resultado": clear the search or assign a role', async () => {
  const user = renderTeam([], 'fernanda');
  expect(screen.getByRole('heading', { name: 'Ninguém da equipe com “fernanda”' })).toBeTruthy();
  // The empty state already says it; "0 pessoas" stays only for screen readers, in the live count.
  expect(screen.getByText('0 pessoas').classList.contains('sr-only')).toBe(true);
  expect(screen.getByRole('button', { name: 'Atribuir papel' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Limpar busca' }));
  expect(router.replace).toHaveBeenCalledWith('/admin/roles/people', { scroll: false });
  expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('');
});
