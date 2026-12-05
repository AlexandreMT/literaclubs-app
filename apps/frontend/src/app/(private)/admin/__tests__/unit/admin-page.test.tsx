import { render, screen } from '@testing-library/react';
import { createTranslator, NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { PlatformPermission } from '@literaclubs/shared';
import ptBR from '../../../../../../messages/pt-BR.json';
import AdminPage from '../../page';

const { myAccess, redirect } = vi.hoisted(() => ({
  myAccess: vi.fn<() => Promise<PlatformPermission[]>>(),
  redirect: vi.fn((href: string): never => {
    throw new Error(`NEXT_REDIRECT ${href}`);
  }),
}));

vi.mock('@/modules/access/data/access-api.client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/access/data/access-api.client')>()),
  fetchMyAccess: myAccess,
}));

vi.mock('next/navigation', () => ({
  notFound: (): never => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect,
}));

vi.mock('next-intl/server', () => ({
  getTranslations: () => Promise.resolve(createTranslator({ locale: 'pt-BR', messages: ptBR })),
}));

beforeEach(() => {
  myAccess.mockReset();
  redirect.mockClear();
});

test.each<[PlatformPermission[]]>([[['metrics.view']], [['metrics.view', 'roles.manage']]])(
  '/admin renders the Dashboard view when the person holds metrics.view (%j)',
  async (permissions) => {
    myAccess.mockResolvedValue(permissions);
    render(
      <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
        {await AdminPage()}
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeTruthy();
    expect(screen.getByText('Visão geral da aplicação.')).toBeTruthy();
    expect(screen.getByText('Métrica A')).toBeTruthy();
    expect(screen.getByText('Métrica B')).toBeTruthy();
    expect(screen.getByText('Métrica C')).toBeTruthy();
    expect(redirect).not.toHaveBeenCalled();
  },
);

test('/admin redirects to /admin/roles when the person holds roles.manage without metrics.view', async () => {
  myAccess.mockResolvedValue(['roles.manage']);
  await expect(AdminPage()).rejects.toThrow('NEXT_REDIRECT /admin/roles');
});

test('/admin shows AdminPanelEmptyState when the person opens the panel with no built area yet', async () => {
  myAccess.mockResolvedValue(['reports.review']);
  render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      {await AdminPage()}
    </NextIntlClientProvider>,
  );

  expect(screen.getByRole('heading', { name: 'Nada para você aqui ainda' })).toBeTruthy();
  expect(redirect).not.toHaveBeenCalled();
});

test('/admin is 404 on its own without any platform permission', async () => {
  myAccess.mockResolvedValue([]);
  await expect(AdminPage()).rejects.toThrow('NEXT_NOT_FOUND');
});
