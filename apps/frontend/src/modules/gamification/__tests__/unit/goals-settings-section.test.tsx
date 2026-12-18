import { Activity, type ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import type { ActionResult } from '../../data/goals.actions';
import { GoalsSettingsSection } from '../../components/goals-settings-section.component';

const { setGoalsEnabledAction, router } = vi.hoisted(() => ({
  setGoalsEnabledAction: vi.fn<(enabled: boolean) => Promise<ActionResult<null>>>(),
  router: { refresh: vi.fn<() => void>() },
}));

vi.mock('@/modules/gamification/data/goals.actions', () => ({ setGoalsEnabledAction }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  setGoalsEnabledAction.mockReset();
  router.refresh.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

test('the profile switch turns goals back on', async () => {
  setGoalsEnabledAction.mockResolvedValue({ ok: true, data: null });

  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <GoalsSettingsSection enabled={false} />
    </NextIntlClientProvider>,
  );

  expect(screen.getByRole('heading', { level: 2, name: 'Metas de leitura' })).toBeTruthy();
  expect(
    screen.getByText(
      'Mostra sua meta anual na estante e em Todos os livros. Quando desligada, aparece só a contagem de livros lidos no ano.',
    ),
  ).toBeTruthy();

  const toggle = screen.getByRole('switch', { name: 'Metas de leitura' });
  expect(toggle.getAttribute('aria-checked')).toBe('false');

  const user = userEvent.setup();
  await user.click(toggle);

  await vi.waitFor(() => {
    expect(setGoalsEnabledAction).toHaveBeenCalledWith(true);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });
});

test('rolls back switch state with error notice on failure, adopts server prop, and ignores stale <Activity> responses', async () => {
  let resolveSlow!: (value: ActionResult<null>) => void;
  setGoalsEnabledAction.mockResolvedValueOnce({ ok: false, errors: ['DEFAULT_API_ERROR'] }).mockReturnValueOnce(
    new Promise((resolve) => {
      resolveSlow = resolve;
    }),
  );

  const view = (enabled: boolean, mode: 'visible' | 'hidden' = 'visible'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <GoalsSettingsSection enabled={enabled} />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view(true));
  const user = userEvent.setup();
  const toggle = screen.getByRole('switch', { name: 'Metas de leitura' });
  expect(toggle.getAttribute('aria-checked')).toBe('true');

  await user.click(toggle);
  expect(await screen.findByText(ptBR.errors.DEFAULT_API_ERROR)).toBeTruthy();
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  expect(router.refresh).not.toHaveBeenCalled();

  rerender(view(false));
  expect(toggle.getAttribute('aria-checked')).toBe('false');

  await user.click(toggle);
  expect(setGoalsEnabledAction).toHaveBeenCalledTimes(2);
  rerender(view(false, 'hidden'));
  rerender(view(false, 'visible'));

  await act(async () => {
    resolveSlow({ ok: true, data: null });
  });
  expect(router.refresh).not.toHaveBeenCalled();
});
