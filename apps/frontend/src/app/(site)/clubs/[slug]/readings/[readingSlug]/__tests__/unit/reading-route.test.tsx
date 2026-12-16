import { render, screen } from '@testing-library/react';
import { createTranslator, NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../../../../messages/pt-BR.json';
import { fetchClubReading } from '@/modules/club/data/club-reading-api.client';
import { memberReadingView } from '@/modules/club/__tests__/mock/club-reading.mock';
import { getSessionUser } from '@/shared/session/session';
import ReadingRoute, { generateMetadata, instant } from '../../page';

const { notFoundMock } = vi.hoisted(() => ({
  notFoundMock: vi.fn<() => never>(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next-intl/server', () => ({
  getTranslations: (namespace: string) =>
    Promise.resolve(createTranslator({ locale: 'pt-BR', messages: ptBR, namespace: namespace as 'club.reading' })),
}));
vi.mock('next/navigation', () => ({ notFound: notFoundMock }));
vi.mock('@/modules/club/data/club-reading-api.client', () => ({ fetchClubReading: vi.fn() }));
vi.mock('@/modules/club/data/club-reading.actions', () => ({ materialDownloadAction: vi.fn() }));
vi.mock('@/shared/session/session', () => ({ getSessionUser: vi.fn() }));
vi.mock('../../../_compose/reading-shelf-card.component', () => ({
  ReadingShelfCard: ({ workId }: { workId: string }) => <p>shelf of {workId}</p>,
}));

const getReading = vi.mocked(fetchClubReading);
const sessionUser = vi.mocked(getSessionUser);
const params = (slug: string, readingSlug: string) => ({ params: Promise.resolve({ slug, readingSlug }) });

beforeEach(() => {
  getReading.mockReset();
  sessionUser.mockReset();
  notFoundMock.mockClear();
});

async function renderRoute() {
  const ui = await ReadingRoute(params('classicos-de-domingo', 'memorias-postumas'));
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );
}

test('renders per request and titles the page with the book', async () => {
  expect(instant).toBe(false);
  getReading.mockResolvedValue({ ok: true, data: memberReadingView() });
  expect(await generateMetadata(params('classicos-de-domingo', 'memorias-postumas'))).toEqual({
    title: 'Memórias Póstumas de Brás Cubas',
  });
});

test('with a session, the page carries the shelf card of the book', async () => {
  getReading.mockResolvedValue({ ok: true, data: memberReadingView() });
  sessionUser.mockResolvedValue({ id: 'account-1' } as Awaited<ReturnType<typeof getSessionUser>>);

  await renderRoute();

  expect(getReading).toHaveBeenCalledWith('classicos-de-domingo', 'memorias-postumas');
  expect(screen.getByRole('heading', { level: 1, name: 'Memórias Póstumas de Brás Cubas' })).toBeTruthy();
  expect(screen.getByText('shelf of work-bras-cubas')).toBeTruthy();
});

test('without a session, no shelf card', async () => {
  getReading.mockResolvedValue({ ok: true, data: memberReadingView() });
  sessionUser.mockResolvedValue(null);

  await renderRoute();

  expect(screen.queryByText(/shelf of/)).toBeNull();
});

test('a 404 or a 400 calls notFound', async () => {
  getReading.mockResolvedValue({ ok: false, status: 404, errors: ['CLUB_READING_NOT_FOUND'], details: [] });
  await expect(ReadingRoute(params('classicos-de-domingo', 'missing'))).rejects.toThrow('NEXT_NOT_FOUND');
  getReading.mockResolvedValue({ ok: false, status: 400, errors: ['INVALID_SLUG'], details: [] });
  await expect(ReadingRoute(params('classicos-de-domingo', 'BAD'))).rejects.toThrow('NEXT_NOT_FOUND');
  expect(notFoundMock).toHaveBeenCalledTimes(2);
});

test('an API failure throws for the error page', async () => {
  getReading.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });
  await expect(ReadingRoute(params('classicos-de-domingo', 'memorias-postumas'))).rejects.toThrow('503');
});
