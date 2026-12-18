import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Link from 'next/link';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { ClubModeratorDefaultsDTO } from '@literaclubs/access';
import type { ClubModeratorDefaultsRequest } from '../../data/access-api.client';
import type { ActionResult } from '../../data/access.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ClubModeratorDefaultsForm } from '../../components/club-moderator-defaults-form.component';
import { savedDefaults, UNKNOWN_CLUB_PERMISSION } from '../mock/club-defaults.mock';

const { saveClubModeratorDefaultsAction, router, toast } = vi.hoisted(() => ({
  saveClubModeratorDefaultsAction:
    vi.fn<(request: ClubModeratorDefaultsRequest) => Promise<ActionResult<ClubModeratorDefaultsDTO>>>(),
  router: { push: vi.fn<(href: string) => void>(), refresh: vi.fn<() => void>() },
  toast: vi.fn<(message: string) => void>(),
}));

vi.mock('@/modules/access/data/access.actions', () => ({ saveClubModeratorDefaultsAction }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  saveClubModeratorDefaultsAction.mockReset();
  router.push.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

function renderForm(defaults: ClubModeratorDefaultsDTO = savedDefaults) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Link href="/admin/roles/people">Pessoas da equipe</Link>
      <ClubModeratorDefaultsForm defaults={defaults} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const switchOf = (name: string) => screen.getByRole('switch', { name: `${name}: ativa por padrão` });
const rowOf = (name: string) => {
  const row = switchOf(name).closest('li');
  if (!row) throw new Error(`no row for ${name}`);
  return row;
};
const bar = () => screen.getByRole('status');
const REACH = 'Vale para quem for nomeado para a moderação daqui em diante. A moderação atual de cada clube não muda.';

test('M1: the delegable switches as saved, the owner-only ones locked, and a clean bar', () => {
  renderForm();
  expect(screen.getByText(/O que uma pessoa recebe quando é nomeada para a moderação de um clube\./)).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Podem ir para a moderação' })).toBeTruthy();
  expect(screen.getByText('Ativa por padrão')).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Só da pessoa dona do clube' })).toBeTruthy();
  expect(screen.getByText('Nunca para a moderação')).toBeTruthy();

  expect(switchOf('Aprovar pedidos de entrada').getAttribute('aria-checked')).toBe('true');
  expect(switchOf('Remover e suspender membros').getAttribute('aria-checked')).toBe('false');
  expect(within(rowOf('Remover e suspender membros')).getByText('A pessoa dona pode conceder')).toBeTruthy();
  expect(within(rowOf('Editar configurações do clube')).getByText('A pessoa dona pode conceder')).toBeTruthy();
  expect(within(rowOf('Aprovar pedidos de entrada')).queryByText('A pessoa dona pode conceder')).toBeNull();
  expect(screen.getByText('Tirar alguém do clube ou suspender por um prazo.')).toBeTruthy();

  for (const name of ['Gerenciar a moderação', 'Transferir o clube', 'Apagar o clube']) {
    const locked = screen.getByRole('switch', { name: `${name}: indisponível` });
    expect(locked.getAttribute('aria-checked')).toBe('false');
    expect(locked.hasAttribute('disabled')).toBe(true);
  }
  expect(screen.getByText('Planos e finanças do clube entram nesta lista numa fase futura.')).toBeTruthy();

  expect(bar().textContent).toContain('Nenhum padrão alterado');
  expect(within(bar()).getByRole('button', { name: 'Salvar padrão' }).hasAttribute('disabled')).toBe(true);
  expect(within(bar()).getByRole('button', { name: 'Descartar' }).hasAttribute('disabled')).toBe(true);
  expect(screen.queryByText(REACH)).toBeNull();
});

test('a changed switch says from what to what, with the reach, and the bar counts the changes', async () => {
  const user = renderForm();
  await user.click(switchOf('Remover e suspender membros'));

  const removeRow = rowOf('Remover e suspender membros');
  expect(switchOf('Remover e suspender membros').getAttribute('aria-checked')).toBe('true');
  expect(within(removeRow).getByText('Desligada → ativa')).toBeTruthy();
  expect(within(removeRow).queryByText('A pessoa dona pode conceder')).toBeNull();
  expect(within(removeRow).getByText(REACH)).toBeTruthy();
  expect(bar().textContent).toBe('1 padrão alterado · vale para novas nomeaçõesDescartarSalvar padrão');

  await user.click(switchOf('Aprovar pedidos de entrada'));
  expect(within(rowOf('Aprovar pedidos de entrada')).getByText('Ativa → desligada')).toBeTruthy();
  expect(bar().textContent).toContain('2 padrões alterados');

  await user.click(switchOf('Aprovar pedidos de entrada'));
  expect(within(rowOf('Aprovar pedidos de entrada')).queryByText('Ativa → desligada')).toBeNull();
  expect(bar().textContent).toContain('1 padrão alterado');
});

test('a switch turned on is marked as an addition and one turned off as a removal, as in the role draft', async () => {
  const user = renderForm();
  await user.click(switchOf('Remover e suspender membros'));
  await user.click(switchOf('Aprovar pedidos de entrada'));
  expect(rowOf('Remover e suspender membros').getAttribute('data-change')).toBe('added');
  expect(rowOf('Aprovar pedidos de entrada').getAttribute('data-change')).toBe('removed');
});

test('"Salvar padrão" sends only the changes, then toasts, refreshes and shows them as saved', async () => {
  saveClubModeratorDefaultsAction.mockResolvedValue({
    ok: true,
    data: {
      ...savedDefaults,
      delegable: savedDefaults.delegable.map((entry) =>
        entry.permission === 'club.members.remove' ? { ...entry, enabled: true } : entry,
      ),
    },
  });
  const user = renderForm();
  await user.click(switchOf('Remover e suspender membros'));
  await user.click(within(bar()).getByRole('button', { name: 'Salvar padrão' }));

  expect(saveClubModeratorDefaultsAction).toHaveBeenCalledWith({ enabled: { 'club.members.remove': true } });
  expect(toast).toHaveBeenCalledWith('Padrão da moderação salvo. Vale para novas nomeações.');
  expect(router.refresh).toHaveBeenCalled();
  expect(switchOf('Remover e suspender membros').getAttribute('aria-checked')).toBe('true');
  expect(within(rowOf('Remover e suspender membros')).queryByText('Desligada → ativa')).toBeNull();
  expect(screen.queryByText(REACH)).toBeNull();
  expect(bar().textContent).toContain('Nenhum padrão alterado');
});

test('a refused save keeps the changes and says why', async () => {
  saveClubModeratorDefaultsAction.mockResolvedValue({ ok: false, errors: ['PERMISSION_NOT_DELEGABLE'], details: [] });
  const user = renderForm();
  await user.click(switchOf('Editar configurações do clube'));
  await user.click(within(bar()).getByRole('button', { name: 'Salvar padrão' }));

  expect(screen.getByText('Esta permissão é só da pessoa dona do clube e não vai para a moderação.')).toBeTruthy();
  expect(toast).not.toHaveBeenCalled();
  expect(router.refresh).not.toHaveBeenCalled();
  expect(bar().textContent).toContain('1 padrão alterado');
});

test('"Descartar" brings back the saved defaults', async () => {
  const user = renderForm();
  await user.click(switchOf('Remover e suspender membros'));
  await user.click(within(bar()).getByRole('button', { name: 'Descartar' }));

  expect(switchOf('Remover e suspender membros').getAttribute('data-state')).toBe('unchecked');
  expect(bar().textContent).toContain('Nenhum padrão alterado');
});

test('leaving with a change asks first; "Sair e descartar" leaves and drops it', async () => {
  const user = renderForm();
  await user.click(switchOf('Remover e suspender membros'));
  await user.click(screen.getByRole('link', { name: 'Pessoas da equipe' }));

  const dialog = screen.getByRole('alertdialog', { name: 'Sair sem salvar o padrão?' });
  expect(within(dialog).getByText('O padrão alterado ainda não foi salvo e vai se perder.')).toBeTruthy();
  await user.click(within(dialog).getByRole('button', { name: 'Sair e descartar' }));

  expect(router.push).toHaveBeenCalledWith('/admin/roles/people');
  expect(switchOf('Remover e suspender membros').getAttribute('aria-checked')).toBe('false');
});

test('without changes, leaving does not ask', async () => {
  const user = renderForm();
  await user.click(screen.getByRole('link', { name: 'Pessoas da equipe' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

test('a permission this build does not know is left out instead of breaking the screen', () => {
  renderForm({
    delegable: [...savedDefaults.delegable, { permission: UNKNOWN_CLUB_PERMISSION, enabled: true }],
    ownerOnly: [...savedDefaults.ownerOnly, UNKNOWN_CLUB_PERMISSION],
  });
  expect(screen.getAllByRole('switch')).toHaveLength(11);
});
