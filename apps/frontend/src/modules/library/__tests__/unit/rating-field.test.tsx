import { Activity, type ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Visibility } from '@literaclubs/library';
import type { ActionResult } from '../../data/library.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { RatingField } from '../../components/rating-field.component';

const { rateReadingAction, router } = vi.hoisted(() => ({
  rateReadingAction:
    vi.fn<
      (readingId: string, input: { rating: number | null; visibility: `${Visibility}` }) => Promise<ActionResult<null>>
    >(),
  router: { refresh: vi.fn<() => void>() },
}));

vi.mock('@/modules/library/data/library.actions', () => ({
  rateReadingAction,
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  rateReadingAction.mockReset();
  router.refresh.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

function renderRating(
  props?: Partial<{ readingId: string; readingNumber: number; rating: number; ratingVisibility: `${Visibility}` }>,
) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <RatingField
        readingId={props?.readingId ?? 'reading-1'}
        readingNumber={props?.readingNumber ?? 2}
        rating={props?.rating}
        ratingVisibility={props?.ratingVisibility}
      />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

test('renders "Sua nota nesta leitura", empty hint, and saves a 1..5 rating defaulting to private', async () => {
  rateReadingAction.mockResolvedValue({ ok: true, data: null });

  const user = renderRating({ rating: undefined, ratingVisibility: undefined });

  expect(screen.getByText('Sua nota nesta leitura')).toBeTruthy();
  expect(screen.getByText('Dê a nota quando quiser, mesmo antes de terminar')).toBeTruthy();
  expect(screen.getByRole('radiogroup', { name: 'Nota da segunda leitura, de 1 a 5' })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Só para você/i })).toBeTruthy();

  await user.click(screen.getByRole('radio', { name: '4' }));

  await vi.waitFor(() => {
    expect(rateReadingAction).toHaveBeenCalledWith('reading-1', { rating: 4, visibility: 'private' });
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  expect(screen.getByRole('radio', { name: '1' }).getAttribute('aria-checked')).toBe('true');
  expect(screen.getByRole('radio', { name: '4' }).getAttribute('aria-checked')).toBe('true');
  expect(screen.getByRole('radio', { name: '5' }).getAttribute('aria-checked')).toBe('false');
  expect(screen.queryByText('Dê a nota quando quiser, mesmo antes de terminar')).toBeNull();
});

test('the rating can be cleared to null', async () => {
  rateReadingAction.mockResolvedValue({ ok: true, data: null });

  const user = renderRating({ rating: 4, ratingVisibility: 'public' });

  await user.click(screen.getByRole('button', { name: 'Limpar nota' }));

  await vi.waitFor(() => {
    expect(rateReadingAction).toHaveBeenCalledWith('reading-1', { rating: null, visibility: 'public' });
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  for (const star of ['1', '2', '3', '4', '5']) {
    expect(screen.getByRole('radio', { name: star }).getAttribute('aria-checked')).toBe('false');
  }
  expect(screen.queryByRole('button', { name: 'Limpar nota' })).toBeNull();
});

test('visibility choice shows "Público: vai aparecer no seu perfil e no feed." and updates visibility', async () => {
  rateReadingAction.mockResolvedValue({ ok: true, data: null });

  const user = renderRating({ rating: 5, ratingVisibility: 'private' });

  await user.click(screen.getByRole('button', { name: /Só para você/i }));

  expect(screen.getByText('Público: vai aparecer no seu perfil e no feed.')).toBeTruthy();
  const privateChoice = screen.getByRole('button', { name: 'Só para você' });
  const publicChoice = screen.getByRole('button', { name: 'Público' });
  expect(privateChoice.getAttribute('aria-pressed')).toBe('true');
  expect(publicChoice.getAttribute('aria-pressed')).toBe('false');

  await user.click(publicChoice);

  await vi.waitFor(() => {
    expect(rateReadingAction).toHaveBeenCalledWith('reading-1', { rating: 5, visibility: 'public' });
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  expect(screen.getByRole('button', { name: /Nota pública/i })).toBeTruthy();
});

test('shows server error inline, guards double clicks, and cleans up on <Activity> hide', async () => {
  let resolveFirst!: (value: ActionResult<null>) => void;
  rateReadingAction.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveFirst = resolve;
    }),
  );

  const view = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <RatingField readingId="reading-1" readingNumber={1} rating={3} ratingVisibility="private" />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view('visible'));
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: /Só para você/i }));
  expect(screen.getByText('Público: vai aparecer no seu perfil e no feed.')).toBeTruthy();

  await user.click(screen.getByRole('radio', { name: '5' }));
  await user.click(screen.getByRole('radio', { name: '2' }));
  expect(rateReadingAction).toHaveBeenCalledTimes(1);

  rerender(view('hidden'));
  rerender(view('visible'));

  expect(screen.queryByText('Público: vai aparecer no seu perfil e no feed.')).toBeNull();

  await act(async () => {
    resolveFirst({ ok: true, data: null });
  });
  expect(router.refresh).not.toHaveBeenCalled();

  rateReadingAction.mockResolvedValueOnce({ ok: false, errors: ['RATING_INVALID'] });
  await user.click(screen.getByRole('radio', { name: '4' }));

  expect(await screen.findByText(ptBR.errors.RATING_INVALID)).toBeTruthy();
  expect(screen.getByRole('radio', { name: '4' }).getAttribute('aria-checked')).toBe('false');
});

test('adopts updated server props when switching readings and ignores prior reading response', async () => {
  let resolveOld!: (value: ActionResult<null>) => void;
  rateReadingAction.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveOld = resolve;
    }),
  );

  const { rerender } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <RatingField readingId="reading-2" readingNumber={2} rating={4} ratingVisibility="public" />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup();

  await user.click(screen.getByRole('radio', { name: '5' }));

  rerender(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <RatingField readingId="reading-1" readingNumber={1} rating={2} ratingVisibility="private" />
    </NextIntlClientProvider>,
  );

  expect(screen.getByRole('radiogroup', { name: 'Nota da primeira leitura, de 1 a 5' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: '2' }).getAttribute('aria-checked')).toBe('true');
  expect(screen.getByRole('radio', { name: '3' }).getAttribute('aria-checked')).toBe('false');
  expect(screen.getByRole('button', { name: /Só para você/i })).toBeTruthy();

  await act(async () => {
    resolveOld({ ok: true, data: null });
  });
  expect(router.refresh).not.toHaveBeenCalled();
});
