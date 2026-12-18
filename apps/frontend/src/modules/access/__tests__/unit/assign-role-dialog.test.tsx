import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { AccountLookupDTO, AssignRolesOutput, RoleDetailDTO } from '@literaclubs/access';
import type { AssignRolesRequest } from '../../data/access-api.client';
import type { ActionResult } from '../../data/access.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { AssignRoleDialog } from '../../components/assign-role-dialog.component';
import { allRoles, PAULO_ID, paulo, pauloModerator } from '../mock/team.mock';

const { lookUpAccountAction, assignRolesAction, router, toast } = vi.hoisted(() => ({
  lookUpAccountAction: vi.fn<(email: string) => Promise<ActionResult<AccountLookupDTO>>>(),
  assignRolesAction:
    vi.fn<(accountId: string, request: AssignRolesRequest) => Promise<ActionResult<AssignRolesOutput>>>(),
  router: { refresh: vi.fn<() => void>() },
  toast: vi.fn<(message: string) => void>(),
}));

vi.mock('@/modules/access/data/access.actions', () => ({ lookUpAccountAction, assignRolesAction }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  lookUpAccountAction.mockReset();
  assignRolesAction.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

/** Opens the dialog and finds the account by its e-mail. */
async function renderAssignDialog({ lookup, roles }: { lookup: AccountLookupDTO; roles: RoleDetailDTO[] }) {
  lookUpAccountAction.mockResolvedValue({ ok: true, data: lookup });
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <AssignRoleDialog roles={roles} />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Atribuir papel' }));
  await user.type(screen.getByLabelText('E-mail da conta'), `${lookup.account.email}{Enter}`);
  await screen.findByText(lookup.account.name);
  return user;
}

const dialog = () => screen.getByRole('dialog', { name: 'Atribuir papel' });

test('P2: the account card and the roles the person can still get', async () => {
  await renderAssignDialog({ lookup: paulo, roles: allRoles });
  expect(lookUpAccountAction).toHaveBeenCalledWith('paulo.mendes@exemplo.com.br');
  expect(within(dialog()).getByText('Conta desde março de 2025 · hoje só Pessoa usuária')).toBeTruthy();
  expect(within(dialog()).getAllByRole('checkbox')).toHaveLength(4);
  expect(within(dialog()).getByText('Todas as permissões, inclusive esta área')).toBeTruthy();
  expect(within(dialog()).getByText('6 permissões')).toBeTruthy();
  expect(within(dialog()).getByText('12 permissões, 3 com dados pessoais')).toBeTruthy();
  expect(within(dialog()).getByText('3 permissões')).toBeTruthy();
  expect(within(dialog()).queryByRole('checkbox', { name: /Pessoa usuária/ })).toBeNull();
});

test('P2 is pinned near the top, as in the mockup, so it grows downwards instead of moving', async () => {
  await renderAssignDialog({ lookup: paulo, roles: allRoles });
  expect(dialog().getAttribute('data-placement')).toBe('top');
});

test('P2: Moderação plus Curadoria shows the effect and "Atribuir 2 papéis"', async () => {
  const user = await renderAssignDialog({ lookup: paulo, roles: allRoles });
  await user.click(screen.getByRole('checkbox', { name: /Moderação/ }));
  await user.click(screen.getByRole('checkbox', { name: /Curadoria de catálogo/ }));
  expect(
    within(dialog()).getByText('Paulo passa a abrir o painel, com 9 permissões. Nenhuma dá acesso a dados pessoais.'),
  ).toBeTruthy();
  expect(within(dialog()).queryByRole('checkbox', { name: /Confirmo/ })).toBeNull();
  expect(screen.getByRole('button', { name: 'Atribuir 2 papéis' }).hasAttribute('disabled')).toBe(false);
});

test('the assign button waits for the confirmation when a role brings personal data', async () => {
  const user = await renderAssignDialog({ lookup: paulo, roles: allRoles });
  await user.click(screen.getByRole('checkbox', { name: /Operações/ }));
  expect(screen.getByRole('button', { name: 'Atribuir 1 papel' }).hasAttribute('disabled')).toBe(true);
  expect(within(dialog()).getByText(/3 dão acesso a dados pessoais\./)).toBeTruthy();

  const confirmation = screen.getByRole('checkbox', { name: /Confirmo que Paulo Mendes passa a ter/ });
  expect(confirmation.getAttribute('aria-checked')).toBe('false');
  await user.click(confirmation);
  expect(confirmation.getAttribute('aria-checked')).toBe('true');
  expect(screen.getByRole('button', { name: 'Atribuir 1 papel' }).hasAttribute('disabled')).toBe(false);
});

test('assigning sends the chosen roles with the confirmation, then refreshes the team', async () => {
  assignRolesAction.mockResolvedValue({
    ok: true,
    data: { accountId: PAULO_ID, permissionCount: 12, sensitivePermissionCount: 3, opensPanel: true },
  });
  const user = await renderAssignDialog({ lookup: paulo, roles: allRoles });
  await user.click(screen.getByRole('checkbox', { name: /Operações/ }));
  await user.click(screen.getByRole('checkbox', { name: /Confirmo/ }));
  await user.click(screen.getByRole('button', { name: 'Atribuir 1 papel' }));

  expect(assignRolesAction).toHaveBeenCalledWith(PAULO_ID, { roleRefs: ['ops_admin'], confirmed: true });
  expect(toast).toHaveBeenCalledWith('Paulo Mendes agora tem Operações.');
  expect(router.refresh).toHaveBeenCalled();
  expect(screen.queryByRole('dialog', { name: 'Atribuir papel' })).toBeNull();
});

test('without a guarded permission the request carries no confirmation', async () => {
  assignRolesAction.mockResolvedValue({
    ok: true,
    data: { accountId: PAULO_ID, permissionCount: 3, sensitivePermissionCount: 0, opensPanel: true },
  });
  const user = await renderAssignDialog({ lookup: paulo, roles: allRoles });
  await user.click(screen.getByRole('checkbox', { name: /Curadoria de catálogo/ }));
  await user.click(screen.getByRole('button', { name: 'Atribuir 1 papel' }));
  expect(assignRolesAction).toHaveBeenCalledWith(PAULO_ID, { roleRefs: [curadoriaRef()] });
});

test('a person who already has a role: it is not offered again and the effect counts it', async () => {
  const user = await renderAssignDialog({ lookup: pauloModerator, roles: allRoles });
  expect(within(dialog()).getByText('Conta desde março de 2025 · hoje com Moderação')).toBeTruthy();
  expect(within(dialog()).queryByRole('checkbox', { name: /Moderação/ })).toBeNull();
  await user.click(screen.getByRole('checkbox', { name: /Curadoria de catálogo/ }));
  expect(
    within(dialog()).getByText('Paulo fica com 9 permissões no painel. Nenhuma dá acesso a dados pessoais.'),
  ).toBeTruthy();
});

test('an e-mail without an account says so on the field, in the words of the e-mail look-up', async () => {
  lookUpAccountAction.mockResolvedValue({ ok: false, errors: ['ACCOUNT_NOT_FOUND'], details: [] });
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <AssignRoleDialog roles={allRoles} />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Atribuir papel' }));
  await user.type(screen.getByLabelText('E-mail da conta'), 'ninguem@exemplo.com{Enter}');
  expect(await screen.findByText('Nenhuma conta com este e-mail.')).toBeTruthy();
  expect(within(dialog()).queryAllByRole('checkbox')).toHaveLength(0);
});

test('an assign error is translated and the dialog stays open', async () => {
  assignRolesAction.mockResolvedValue({ ok: false, errors: ['CONFIRMATION_REQUIRED'], details: [] });
  const user = await renderAssignDialog({ lookup: paulo, roles: allRoles });
  await user.click(screen.getByRole('checkbox', { name: /Curadoria de catálogo/ }));
  await user.click(screen.getByRole('button', { name: 'Atribuir 1 papel' }));
  expect(await screen.findByText(ptBR.errors.CONFIRMATION_REQUIRED)).toBeTruthy();
  expect(router.refresh).not.toHaveBeenCalled();
  expect(dialog()).toBeTruthy();
});

function curadoriaRef(): string {
  const role = allRoles.find((entry) => entry.name === 'Curadoria de catálogo');
  return role?.ref ?? 'missing';
}
