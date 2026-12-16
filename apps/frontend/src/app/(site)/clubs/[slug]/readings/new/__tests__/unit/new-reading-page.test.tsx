import { render, screen } from '@testing-library/react';
import { createTranslator, NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import { fetchClubBySlug } from '@/modules/club/data/club-api.client';
import { fetchCurrentReadings } from '@/modules/club/data/club-reading-api.client';
import { completeDraftView } from '@/modules/club/__tests__/mock/club-draft.mock';
import { currentReadings } from '@/modules/club/__tests__/mock/club-reading.mock';
import ptBR from '../../../../../../../../../messages/pt-BR.json';
import NewReadingRoute, { generateMetadata, instant } from '../../page';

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
vi.mock('@/modules/club/data/club-api.client', () => ({ fetchClubBySlug: vi.fn() }));
vi.mock('@/modules/club/data/club-reading-api.client', () => ({ fetchCurrentReadings: vi.fn() }));
vi.mock('../../../_compose/start-reading-form.component', () => ({
  StartReadingForm: (props: { clubSlug: string; timeZone: string; meetingCadence: string | null }) => (
    <p>
      start form {props.clubSlug} {props.timeZone} {props.meetingCadence}
    </p>
  ),
}));

const getClub = vi.mocked(fetchClubBySlug);
const getCurrent = vi.mocked(fetchCurrentReadings);
const params = (slug: string) => ({ params: Promise.resolve({ slug }) });
const club = completeDraftView({ slug: 'classicos-de-domingo', status: 'published', meetingCadence: 'biweekly' });

beforeEach(() => {
  getClub.mockReset();
  getCurrent.mockReset();
  notFoundMock.mockClear();
});

test('renders per request with its own title', async () => {
  expect(instant).toBe(false);
  expect(await generateMetadata()).toEqual({ title: 'Nova leitura do clube' });
});

test('a manager gets the start form with the club zone and cadence', async () => {
  getClub.mockResolvedValue({ ok: true, data: club });
  getCurrent.mockResolvedValue({ ok: true, data: currentReadings({ canManage: true }) });

  const ui = await NewReadingRoute(params('classicos-de-domingo'));
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );

  expect(getClub).toHaveBeenCalledWith('classicos-de-domingo');
  expect(getCurrent).toHaveBeenCalledWith('classicos-de-domingo');
  expect(screen.getByRole('heading', { level: 1, name: 'Nova leitura do clube' })).toBeTruthy();
  expect(screen.getByText('start form classicos-de-domingo America/Sao_Paulo biweekly')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Voltar ao clube' }).getAttribute('href')).toBe(
    '/clubs/classicos-de-domingo',
  );
});

test('a plain member gets notFound', async () => {
  getClub.mockResolvedValue({ ok: true, data: club });
  getCurrent.mockResolvedValue({ ok: true, data: currentReadings({ canManage: false }) });

  await expect(NewReadingRoute(params('classicos-de-domingo'))).rejects.toThrow('NEXT_NOT_FOUND');
});

test('a missing club or an unreadable list gets notFound', async () => {
  getClub.mockResolvedValue({ ok: false, status: 404, errors: ['CLUB_NOT_FOUND'], details: [] });
  getCurrent.mockResolvedValue({ ok: false, status: 404, errors: ['CLUB_NOT_FOUND'], details: [] });
  await expect(NewReadingRoute(params('missing'))).rejects.toThrow('NEXT_NOT_FOUND');

  getClub.mockResolvedValue({ ok: true, data: club });
  await expect(NewReadingRoute(params('classicos-de-domingo'))).rejects.toThrow('NEXT_NOT_FOUND');
});

test('an API failure on the club throws for the error page', async () => {
  getClub.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });
  getCurrent.mockResolvedValue({ ok: true, data: currentReadings({ canManage: true }) });
  await expect(NewReadingRoute(params('classicos-de-domingo'))).rejects.toThrow('503');
});
