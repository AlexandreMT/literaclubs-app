import { Activity, useState, type ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { ReadingGoalProgressDTO } from '@literaclubs/gamification';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import type { ActionResult } from '../../data/goals.actions';
import { ReadingGoalDialog } from '../../components/reading-goal-dialog.component';

const { setGoalAction, removeGoalAction, setGoalsEnabledAction, router } = vi.hoisted(() => ({
  setGoalAction: vi.fn<(year: number, targetBooks: number) => Promise<ActionResult<ReadingGoalProgressDTO>>>(),
  removeGoalAction: vi.fn<(year: number) => Promise<ActionResult<null>>>(),
  setGoalsEnabledAction: vi.fn<(enabled: boolean) => Promise<ActionResult<null>>>(),
  router: { refresh: vi.fn<() => void>() },
}));

vi.mock('@/modules/gamification/data/goals.actions', () => ({
  setGoalAction,
  removeGoalAction,
  setGoalsEnabledAction,
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  setGoalAction.mockReset();
  removeGoalAction.mockReset();
  setGoalsEnabledAction.mockReset();
  router.refresh.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

const defaultProgress: ReadingGoalProgressDTO = {
  year: 2026,
  enabled: true,
  target: 24,
  finished: 14,
  reached: false,
};

function ControlledHost({ progress = defaultProgress }: { progress?: ReadingGoalProgressDTO }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir meta
      </button>
      <ReadingGoalDialog progress={progress} open={open} onOpenChange={setOpen} />
    </>
  );
}

function renderDialog(progress: ReadingGoalProgressDTO = defaultProgress) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ControlledHost progress={progress} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const dialog = () => screen.getByRole('dialog');

test('the dialog refuses 0 and 2.5 before sending', async () => {
  const user = renderDialog({ year: 2026, enabled: true, finished: 14, reached: false });
  await user.click(screen.getByRole('button', { name: 'Abrir meta' }));

  const dlg = dialog();
  const targetInput = within(dlg).getByLabelText('Livros') as HTMLInputElement;
  expect(targetInput.value).toBe('');

  await user.type(targetInput, '0');
  await user.click(within(dlg).getByRole('button', { name: 'Salvar meta' }));
  expect(await within(dlg).findByText(ptBR.errors.GOAL_TARGET_INVALID)).toBeTruthy();
  expect(setGoalAction).not.toHaveBeenCalled();

  await user.clear(targetInput);
  await user.type(targetInput, '2.5');
  await user.click(within(dlg).getByRole('button', { name: 'Salvar meta' }));
  expect(await within(dlg).findByText(ptBR.errors.GOAL_TARGET_INVALID)).toBeTruthy();
  expect(setGoalAction).not.toHaveBeenCalled();

  await user.clear(targetInput);
  await user.type(targetInput, '100000');
  await user.click(within(dlg).getByRole('button', { name: 'Salvar meta' }));
  expect(await within(dlg).findByText(ptBR.errors.GOAL_TARGET_INVALID)).toBeTruthy();
  expect(setGoalAction).not.toHaveBeenCalled();
});

test('saves targetBooks for current or next year, closes dialog, and refreshes', async () => {
  setGoalAction.mockResolvedValue({
    ok: true,
    data: { year: 2027, enabled: true, target: 30, finished: 0, reached: false },
  });

  const user = renderDialog();
  await user.click(screen.getByRole('button', { name: 'Abrir meta' }));

  const dlg = dialog();
  expect(within(dlg).getByText(/Já são 14 em 2026\./)).toBeTruthy();
  const targetInput = within(dlg).getByLabelText('Livros') as HTMLInputElement;
  expect(targetInput.value).toBe('24');

  const yearSelect = within(dlg).getByLabelText('Ano') as HTMLSelectElement;
  expect(Array.from(yearSelect.options).map((option) => option.value)).toEqual(['2026', '2027']);

  await user.selectOptions(yearSelect, '2027');
  expect(within(dlg).queryByText(/Já são 14 em 2026\./)).toBeNull();
  expect(within(dlg).queryByRole('button', { name: 'Remover meta' })).toBeNull();

  await user.clear(targetInput);
  await user.type(targetInput, '30');
  await user.click(within(dlg).getByRole('button', { name: 'Salvar meta' }));

  await vi.waitFor(() => {
    expect(setGoalAction).toHaveBeenCalledWith(2027, 30);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(router.refresh).toHaveBeenCalledTimes(1);
});

test('shows "Remover meta" only when a goal is set for the year and removes it', async () => {
  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ControlledHost progress={{ year: 2026, enabled: true, finished: 14, reached: false }} />
    </NextIntlClientProvider>,
  );
  const userNoGoal = userEvent.setup();
  await userNoGoal.click(screen.getByRole('button', { name: 'Abrir meta' }));
  expect(within(dialog()).queryByRole('button', { name: 'Remover meta' })).toBeNull();
  unmount();

  removeGoalAction.mockResolvedValue({ ok: true, data: null });
  const user = renderDialog();
  await user.click(screen.getByRole('button', { name: 'Abrir meta' }));
  await user.click(within(dialog()).getByRole('button', { name: 'Remover meta' }));

  await vi.waitFor(() => {
    expect(removeGoalAction).toHaveBeenCalledWith(2026);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(router.refresh).toHaveBeenCalledTimes(1);
});

test('"Não quero acompanhar metas" turns goals off and closes the dialog', async () => {
  setGoalsEnabledAction.mockResolvedValue({ ok: true, data: null });

  const user = renderDialog();
  await user.click(screen.getByRole('button', { name: 'Abrir meta' }));
  await user.click(within(dialog()).getByRole('button', { name: 'Não quero acompanhar metas' }));

  await vi.waitFor(() => {
    expect(setGoalsEnabledAction).toHaveBeenCalledWith(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(router.refresh).toHaveBeenCalledTimes(1);
});

test('surfaces API error codes inside the dialog and resets on close / <Activity> hide', async () => {
  let resolveSlow!: (value: ActionResult<ReadingGoalProgressDTO>) => void;
  setGoalAction.mockResolvedValueOnce({ ok: false, errors: ['GOAL_TARGET_INVALID'] }).mockReturnValueOnce(
    new Promise((resolve) => {
      resolveSlow = resolve;
    }),
  );

  const view = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <ControlledHost />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view('visible'));
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Abrir meta' }));
  await user.click(within(dialog()).getByRole('button', { name: 'Salvar meta' }));
  expect(await within(dialog()).findByText(ptBR.errors.GOAL_TARGET_INVALID)).toBeTruthy();

  await user.clear(within(dialog()).getByLabelText('Livros'));
  await user.type(within(dialog()).getByLabelText('Livros'), '18');
  await user.click(within(dialog()).getByRole('button', { name: 'Salvar meta' }));
  expect(setGoalAction).toHaveBeenCalledTimes(2);

  rerender(view('hidden'));
  rerender(view('visible'));
  expect(screen.queryByRole('dialog')).toBeNull();

  await act(async () => {
    resolveSlow({ ok: true, data: { year: 2026, enabled: true, target: 18, finished: 14, reached: false } });
  });
  expect(router.refresh).not.toHaveBeenCalled();

  await user.click(screen.getByRole('button', { name: 'Abrir meta' }));
  expect((within(dialog()).getByLabelText('Livros') as HTMLInputElement).value).toBe('24');
});
