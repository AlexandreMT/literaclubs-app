import { render, screen } from '@testing-library/react';
import { createTranslator, NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../../messages/pt-BR.json';
import { fetchClubBySlug } from '@/modules/club/data/club-api.client';
import { completeDraftView } from '@/modules/club/__tests__/mock/club-draft.mock';
import ClubRoute, { generateMetadata, instant } from '../../page';

const { notFoundMock } = vi.hoisted(() => ({
  notFoundMock: vi.fn<() => never>(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next-intl/server', () => ({
  getTranslations: (namespace: string) =>
    Promise.resolve(createTranslator({ locale: 'pt-BR', messages: ptBR, namespace: namespace as 'club.page' })),
}));
vi.mock('next/navigation', () => ({ notFound: notFoundMock }));
vi.mock('@/modules/club/data/club-api.client', () => ({ fetchClubBySlug: vi.fn() }));

const getClub = vi.mocked(fetchClubBySlug);
const params = (slug: string) => ({ params: Promise.resolve({ slug }) });

beforeEach(() => {
  getClub.mockReset();
  notFoundMock.mockClear();
});

test('renders per request and titles the page with the club name', async () => {
  expect(instant).toBe(false);
  getClub.mockResolvedValue({ ok: true, data: completeDraftView({ status: 'published' }) });
  expect(await generateMetadata(params('sertoes-e-veredas'))).toEqual({ title: 'Sertões e Veredas' });
});

test('a club found renders its page with the rules', async () => {
  getClub.mockResolvedValue({ ok: true, data: completeDraftView({ status: 'published' }) });

  const ui = await ClubRoute(params('sertoes-e-veredas'));
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );

  expect(getClub).toHaveBeenCalledWith('sertoes-e-veredas');
  expect(screen.getByRole('heading', { level: 1, name: 'Sertões e Veredas' })).toBeTruthy();
  expect(screen.getByText(/Leia o livro antes do encontro/)).toBeTruthy();
});

test('a 404 calls notFound', async () => {
  getClub.mockResolvedValue({ ok: false, status: 404, errors: ['CLUB_NOT_FOUND'], details: [] });
  await expect(ClubRoute(params('missing'))).rejects.toThrow('NEXT_NOT_FOUND');
  expect(notFoundMock).toHaveBeenCalledTimes(1);
});

test('an API failure throws for the error page', async () => {
  getClub.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });
  await expect(ClubRoute(params('sertoes-e-veredas'))).rejects.toThrow('503');
});
