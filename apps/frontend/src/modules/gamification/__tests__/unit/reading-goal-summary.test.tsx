import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { ReadingGoalProgressDTO } from '@literaclubs/gamification';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import type { ActionResult } from '../../data/goals.actions';
import { ReadingGoalSummary } from '../../components/reading-goal-summary.component';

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
  setGoalAction.mockReset();
  removeGoalAction.mockReset();
  setGoalsEnabledAction.mockReset();
  router.refresh.mockReset();
});

function hasSpanText(expected: string) {
  return (_: string, node: Element | null) => node?.tagName === 'SPAN' && node.textContent === expected;
}

function renderSummary(progress: ReadingGoalProgressDTO, variant: 'shelves' | 'books') {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ReadingGoalSummary progress={progress} variant={variant} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

test('goals off: no "de 24" and no "Definir meta"', () => {
  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ReadingGoalSummary progress={{ year: 2026, enabled: false, finished: 14, reached: false }} variant="shelves" />
    </NextIntlClientProvider>,
  );

  expect(screen.getByText('14 livros lidos em 2026')).toBeTruthy();
  expect(screen.queryByText(/de 24/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Definir meta' })).toBeNull();
  expect(screen.queryByRole('progressbar')).toBeNull();
  unmount();

  const { container } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ReadingGoalSummary progress={{ year: 2026, enabled: false, finished: 14, reached: false }} variant="books" />
    </NextIntlClientProvider>,
  );
  expect(container.firstChild).toBeNull();
});

test('1 livro / 2 livros with =1', () => {
  const { unmount: u1 } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ReadingGoalSummary progress={{ year: 2026, enabled: false, finished: 0, reached: false }} variant="shelves" />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText('0 livros lidos em 2026')).toBeTruthy();
  u1();

  const { unmount: u2 } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ReadingGoalSummary progress={{ year: 2026, enabled: false, finished: 1, reached: false }} variant="shelves" />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText('1 livro lido em 2026')).toBeTruthy();
  u2();

  const { unmount: u3 } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ReadingGoalSummary progress={{ year: 2026, enabled: false, finished: 2, reached: false }} variant="shelves" />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText('2 livros lidos em 2026')).toBeTruthy();
  u3();

  const { unmount: u4 } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ReadingGoalSummary
        progress={{ year: 2026, enabled: true, target: 1, finished: 0, reached: false }}
        variant="shelves"
      />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText(hasSpanText('Em 2026: 0 de 1 livro'))).toBeTruthy();
  u4();

  const { unmount: u5 } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ReadingGoalSummary
        progress={{ year: 2026, enabled: true, target: 2, finished: 1, reached: false }}
        variant="shelves"
      />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText(hasSpanText('Em 2026: 1 de 2 livros'))).toBeTruthy();
  u5();

  renderSummary({ year: 2026, enabled: true, target: 1, finished: 1, reached: true }, 'shelves');
  expect(screen.getByText(hasSpanText('Em 2026: 1 de 1 livro. Meta cumprida.'))).toBeTruthy();
});

test('no goal (enabled=true, target undefined): shelves shows count + "Definir meta" that opens dialog; books renders nothing', async () => {
  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ReadingGoalSummary progress={{ year: 2026, enabled: true, finished: 14, reached: false }} variant="books" />
    </NextIntlClientProvider>,
  );
  expect(screen.queryByRole('button', { name: 'Definir meta' })).toBeNull();
  expect(screen.queryByText(/livros lidos/)).toBeNull();
  unmount();

  const user = renderSummary({ year: 2026, enabled: true, finished: 14, reached: false }, 'shelves');
  expect(screen.getByText('14 livros lidos em 2026')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Definir meta' }));
  expect(await screen.findByRole('dialog', { name: 'Meta pessoal' })).toBeTruthy();
});

test('goal set: shelves shows "Em 2026: 14 de 24 livros" + bar + edit trigger; books shows "Meta: 14 de 24" + bar', async () => {
  const progress: ReadingGoalProgressDTO = {
    year: 2026,
    enabled: true,
    target: 24,
    finished: 14,
    reached: false,
  };

  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ReadingGoalSummary progress={progress} variant="books" />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText(hasSpanText('Meta: 14 de 24'))).toBeTruthy();
  const booksBar = screen.getByRole('progressbar', { name: 'Meta do ano' });
  expect(booksBar.getAttribute('aria-valuenow')).toBe('14');
  expect(booksBar.getAttribute('aria-valuemax')).toBe('24');
  expect((booksBar.firstElementChild as HTMLElement).style.width).toBe('58%');
  expect(screen.queryByRole('button', { name: /Editar meta/ })).toBeNull();
  unmount();

  const user = renderSummary(progress, 'shelves');
  expect(screen.getByText(hasSpanText('Em 2026: 14 de 24 livros'))).toBeTruthy();
  const shelvesBar = screen.getByRole('progressbar', { name: 'Meta do ano' });
  expect(shelvesBar.getAttribute('aria-valuenow')).toBe('14');
  expect(shelvesBar.getAttribute('aria-valuemax')).toBe('24');
  expect((shelvesBar.firstElementChild as HTMLElement).style.width).toBe('58%');

  await user.click(screen.getByRole('button', { name: 'Editar meta' }));
  const dlg = await screen.findByRole('dialog', { name: 'Meta pessoal' });
  expect((dlg.querySelector('input') as HTMLInputElement).value).toBe('24');
});

test('reached: the sentence changes and the bar is full, no extra decoration', () => {
  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ReadingGoalSummary
        progress={{ year: 2026, enabled: true, target: 24, finished: 24, reached: true }}
        variant="shelves"
      />
    </NextIntlClientProvider>,
  );

  expect(screen.getByText(hasSpanText('Em 2026: 24 de 24 livros. Meta cumprida.'))).toBeTruthy();
  const shelvesBar = screen.getByRole('progressbar', { name: 'Meta do ano' });
  expect(shelvesBar.getAttribute('aria-valuenow')).toBe('24');
  expect(shelvesBar.getAttribute('aria-valuemax')).toBe('24');
  expect((shelvesBar.firstElementChild as HTMLElement).style.width).toBe('100%');
  expect(screen.queryByText(/confete|parabéns|!/i)).toBeNull();
  unmount();

  renderSummary({ year: 2026, enabled: true, target: 24, finished: 28, reached: true }, 'books');
  expect(screen.getByText(hasSpanText('Meta: 28 de 24. Meta cumprida.'))).toBeTruthy();
  const booksBar = screen.getByRole('progressbar', { name: 'Meta do ano' });
  expect(booksBar.getAttribute('aria-valuenow')).toBe('24');
  expect(booksBar.getAttribute('aria-valuemax')).toBe('24');
  expect((booksBar.firstElementChild as HTMLElement).style.width).toBe('100%');
  expect(screen.queryByText(/confete|parabéns|!/i)).toBeNull();
});
