import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { RoleRefDTO } from '@literaclubs/access';
import type { RoleTextRequest } from '../../data/access-api.client';
import type { ActionResult } from '../../data/access.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { NewRoleDialog } from '../../components/new-role-dialog.component';

const NEW_ROLE_ID = '00000000-0000-4000-8000-0000000000c1';

const { createRoleAction, push } = vi.hoisted(() => ({
  createRoleAction: vi.fn<(role: RoleTextRequest) => Promise<ActionResult<RoleRefDTO>>>(),
  push: vi.fn<(href: string) => void>(),
}));

vi.mock('@/modules/access/data/access.actions', () => ({ createRoleAction }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  createRoleAction.mockReset();
  push.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

function renderDialog() {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <NewRoleDialog />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, name: string, description: string) {
  await user.click(screen.getByRole('button', { name: 'Novo papel' }));
  if (name) await user.type(screen.getByLabelText('Nome'), name);
  if (description) await user.type(screen.getByLabelText('Descrição'), description);
  await user.click(screen.getByRole('button', { name: 'Criar papel' }));
}

test('"Novo papel" asks only the name and the description', async () => {
  const user = renderDialog();
  await user.click(screen.getByRole('button', { name: 'Novo papel' }));
  const dialog = screen.getByRole('dialog', { name: 'Novo papel' });
  expect(dialog.querySelectorAll('input, textarea, select')).toHaveLength(2);
});

test('creating a role leads to its draft', async () => {
  createRoleAction.mockResolvedValue({
    ok: true,
    data: { ref: NEW_ROLE_ID, id: NEW_ROLE_ID, key: null, name: 'Curadoria de catálogo' },
  });
  const user = renderDialog();
  await fillAndSubmit(user, 'Curadoria de catálogo', 'Mantém obras, edições e gêneros em ordem.');
  expect(createRoleAction).toHaveBeenCalledWith({
    name: 'Curadoria de catálogo',
    description: 'Mantém obras, edições e gêneros em ordem.',
  });
  expect(push).toHaveBeenCalledWith(`/admin/roles/${NEW_ROLE_ID}`);
  expect(screen.queryByRole('dialog', { name: 'Novo papel' })).toBeNull();
});

test('the form checks the name with the role name rules before calling the API', async () => {
  const user = renderDialog();
  await fillAndSubmit(user, 'C', 'Mantém obras.');
  expect(await screen.findByText(ptBR.errors.ROLE_NAME_TOO_SHORT)).toBeTruthy();
  expect(createRoleAction).not.toHaveBeenCalled();
});

test('an error code from the API is translated and the dialog stays open', async () => {
  createRoleAction.mockResolvedValue({ ok: false, errors: ['FORBIDDEN'], details: [] });
  const user = renderDialog();
  await fillAndSubmit(user, 'Curadoria de catálogo', 'Mantém obras.');
  expect(await screen.findByText(ptBR.errors.FORBIDDEN)).toBeTruthy();
  expect(screen.getByRole('dialog', { name: 'Novo papel' })).toBeTruthy();
  expect(push).not.toHaveBeenCalled();
});

test('a field error code from the API lands on its field', async () => {
  createRoleAction.mockResolvedValue({ ok: false, errors: ['ROLE_DESCRIPTION_TOO_LONG'], details: [] });
  const user = renderDialog();
  await fillAndSubmit(user, 'Curadoria de catálogo', 'Mantém obras.');
  const message = await screen.findByText(ptBR.errors.ROLE_DESCRIPTION_TOO_LONG);
  expect(screen.getByLabelText('Descrição').getAttribute('aria-describedby')).toContain(
    message.getAttribute('id') ?? 'missing',
  );
});
