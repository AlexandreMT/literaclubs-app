import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ClubCoverField } from '../../components/club-cover-field.component';
import { ClubWizard } from '../../components/club-wizard.component';
import { draftView } from '../mock/club-draft.mock';

const actions = vi.hoisted(() => ({
  startDraftAction: vi.fn(),
  saveDraftStepAction: vi.fn(),
  currentDraftAction: vi.fn(),
  checkSlugAction: vi.fn(),
  searchGenresAction: vi.fn(),
  removeCoverAction: vi.fn(),
  discardDraftAction: vi.fn(),
  publishDraftAction: vi.fn(),
}));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }));

vi.mock('@/modules/club/data/club.actions', () => actions);
vi.mock('next/navigation', () => ({ useRouter: () => router }));

/** Records each request; the test plays the server by calling `progress` and `respond`. */
class FakeXhr {
  static instances: FakeXhr[] = [];
  upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  method = '';
  url = '';
  body: FormData | null = null;
  status = 0;
  responseText = '';
  responseURL = '';
  private headers: Record<string, string> = {};

  constructor() {
    FakeXhr.instances.push(this);
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader() {}
  send(body: FormData) {
    this.body = body;
  }
  abort() {
    this.onabort?.();
  }
  getResponseHeader(name: string) {
    return this.headers[name.toLowerCase()] ?? null;
  }
  progress(loaded: number, total: number) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total } as ProgressEvent);
  }
  respond(
    status: number,
    body: string,
    contentType = 'application/json',
    responseURL = 'http://localhost/clubs/new/cover',
  ) {
    this.status = status;
    this.responseText = body;
    this.responseURL = responseURL;
    this.headers['content-type'] = contentType;
    this.onload?.();
  }
}

const originalXhr = globalThis.XMLHttpRequest;

beforeEach(() => {
  FakeXhr.instances = [];
  globalThis.XMLHttpRequest = FakeXhr as unknown as typeof XMLHttpRequest;
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
  for (const action of Object.values(actions)) action.mockReset();
  actions.checkSlugAction.mockResolvedValue({ ok: true, data: { slug: 'x', available: true, suggestion: null } });
});

afterEach(() => {
  globalThis.XMLHttpRequest = originalXhr;
});

const MB = 1024 * 1024;

function fileOf(size: number, name: string, type: string): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

function renderField(clubId: string | null = 'club-1', onPendingFile = vi.fn()) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubCoverField clubId={clubId} coverUrl={null} onPendingFile={onPendingFile} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup({ applyAccept: false });
}

const fileInput = () => screen.getByLabelText('Imagem de capa', { selector: 'input' }) as HTMLInputElement;

test('the empty state offers to choose or drop an image', () => {
  renderField();
  expect(screen.getByRole('button', { name: 'Escolher imagem' })).toBeTruthy();
  expect(screen.getByText('Ou arraste aqui. Horizontal, JPG ou PNG, até 5 MB.')).toBeTruthy();
});

test('a 9 MB file is refused with its real size and nothing is uploaded', async () => {
  const user = renderField();

  await user.upload(fileInput(), fileOf(9 * MB, 'big.jpg', 'image/jpeg'));

  expect(await screen.findByText('A imagem tem 9 MB. Envie uma de até 5 MB.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Escolher outra' })).toBeTruthy();
  expect(FakeXhr.instances).toHaveLength(0);
});

test('a GIF is refused with the type message', async () => {
  const user = renderField();

  await user.upload(fileInput(), fileOf(MB, 'moving.gif', 'image/gif'));

  expect(await screen.findByText('Envie uma imagem JPG ou PNG.')).toBeTruthy();
  expect(FakeXhr.instances).toHaveLength(0);
});

test('on a new club the file stays in the browser as a pending preview', async () => {
  const onPendingFile = vi.fn();
  const user = renderField(null, onPendingFile);
  const file = fileOf(MB, 'cover.png', 'image/png');

  await user.upload(fileInput(), file);

  expect(onPendingFile).toHaveBeenCalledWith(file);
  expect(screen.getByRole('img', { name: 'Capa do clube' })).toBeTruthy();
  expect(FakeXhr.instances).toHaveLength(0);
  await user.click(screen.getByRole('button', { name: 'Remover' }));
  expect(onPendingFile).toHaveBeenLastCalledWith(null);
});

test('a server refusal shows its message and a redirect answer counts as a failure', async () => {
  const user = renderField();

  await user.upload(fileInput(), fileOf(MB, 'tall.jpg', 'image/jpeg'));
  act(() => {
    FakeXhr.instances[0]?.respond(400, JSON.stringify({ ok: false, errors: ['IMAGE_NOT_LANDSCAPE'], details: [] }));
  });
  expect(await screen.findByText('A imagem deve ser horizontal, mais larga do que alta.')).toBeTruthy();

  await user.upload(fileInput(), fileOf(MB, 'again.jpg', 'image/jpeg'));
  act(() => {
    FakeXhr.instances[1]?.respond(200, '<html></html>', 'text/html', 'http://localhost/sign-in');
  });
  expect(await screen.findByText('Ocorreu um erro inesperado na comunicação com o servidor.')).toBeTruthy();
});

test('while uploading, the percentage shows and the name field stays enabled', async () => {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubWizard
        draft={draftView()}
        step="identity"
        fromReview={false}
        defaults={{ timeZone: 'America/Sao_Paulo', timeZoneDetected: true, primaryLanguage: 'pt', countryCode: 'BR' }}
      />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup({ applyAccept: false });

  await user.upload(fileInput(), fileOf(MB, 'cover.jpg', 'image/jpeg'));
  const request = FakeXhr.instances[0];
  expect(request?.method).toBe('POST');
  expect(request?.url).toBe('/clubs/new/cover');
  expect(request?.body?.get('clubId')).toBe('club-1');
  act(() => {
    request?.progress(62, 100);
  });

  expect(await screen.findByText('Enviando capa… 62%')).toBeTruthy();
  expect((screen.getByRole('textbox', { name: 'Nome do clube' }) as HTMLInputElement).disabled).toBe(false);

  act(() => {
    request?.respond(200, JSON.stringify({ ok: true, data: { coverMediaId: 'm1', coverUrl: 'http://cdn/c.webp' } }));
  });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Trocar' })).toBeTruthy());
  expect(screen.queryByText(/Enviando capa/)).toBeNull();
});

test('on a new club the pending cover goes up once the first "Continuar" has created the draft', async () => {
  const draft = draftView();
  actions.startDraftAction.mockResolvedValue({ ok: true, data: { draft, slugConflict: null } });
  actions.saveDraftStepAction.mockResolvedValue({ ok: true, data: { draft, slugConflict: null } });
  router.push.mockReset();
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubWizard
        draft={null}
        step="identity"
        fromReview={false}
        defaults={{ timeZone: 'America/Sao_Paulo', timeZoneDetected: true, primaryLanguage: 'pt', countryCode: 'BR' }}
      />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup({ applyAccept: false });

  await user.upload(fileInput(), fileOf(MB, 'cover.jpg', 'image/jpeg'));
  expect(FakeXhr.instances).toHaveLength(0);
  await user.type(screen.getByRole('textbox', { name: 'Nome do clube' }), 'Sertões e Veredas');
  await user.click(screen.getByRole('button', { name: 'Continuar' }));

  await waitFor(() => expect(FakeXhr.instances).toHaveLength(1));
  expect(FakeXhr.instances[0]?.body?.get('clubId')).toBe('club-1');
  expect(actions.saveDraftStepAction).not.toHaveBeenCalled();
  act(() => {
    FakeXhr.instances[0]?.respond(
      200,
      JSON.stringify({ ok: true, data: { coverMediaId: 'm1', coverUrl: 'http://cdn/c.webp' } }),
    );
  });

  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/clubs/new?step=audience'));
  expect(actions.saveDraftStepAction).toHaveBeenCalledWith('club-1', 'identity', {
    name: 'Sertões e Veredas',
    description: null,
    introVideoUrl: null,
  });
});

const NEW_CLUB_DEFAULTS = {
  timeZone: 'America/Sao_Paulo',
  timeZoneDetected: true,
  primaryLanguage: 'pt',
  countryCode: 'BR',
};

test('a pending cover the server refuses is dropped: the refusal shows and the next "Continuar" goes on without it', async () => {
  const draft = draftView();
  actions.startDraftAction.mockResolvedValue({ ok: true, data: { draft, slugConflict: null } });
  actions.saveDraftStepAction.mockResolvedValue({ ok: true, data: { draft, slugConflict: null } });
  router.push.mockReset();
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubWizard draft={null} step="identity" fromReview={false} defaults={NEW_CLUB_DEFAULTS} />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup({ applyAccept: false });

  await user.upload(fileInput(), fileOf(MB, 'tall.jpg', 'image/jpeg'));
  await user.type(screen.getByRole('textbox', { name: 'Nome do clube' }), 'Sertões e Veredas');
  await user.click(screen.getByRole('button', { name: 'Continuar' }));
  await waitFor(() => expect(FakeXhr.instances).toHaveLength(1));
  act(() => {
    FakeXhr.instances[0]?.respond(400, JSON.stringify({ ok: false, errors: ['IMAGE_NOT_LANDSCAPE'], details: [] }));
  });

  expect(await screen.findByText('A imagem deve ser horizontal, mais larga do que alta.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Escolher outra' })).toBeTruthy();
  await waitFor(() => expect(actions.saveDraftStepAction).toHaveBeenCalledTimes(1));
  expect(router.push).not.toHaveBeenCalled();

  await user.click(screen.getByRole('button', { name: 'Continuar' }));

  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/clubs/new?step=audience'));
  expect(FakeXhr.instances).toHaveLength(1);
  expect(actions.startDraftAction).toHaveBeenCalledTimes(1);
});

test('while a cover goes up on a draft, "Continuar" and "Continuar depois" wait for it', async () => {
  router.push.mockReset();
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubWizard draft={draftView()} step="identity" fromReview={false} defaults={NEW_CLUB_DEFAULTS} />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup({ applyAccept: false });

  await user.upload(fileInput(), fileOf(MB, 'cover.jpg', 'image/jpeg'));
  const continueButton = screen.getByRole('button', { name: 'Continuar' }) as HTMLButtonElement;
  const laterButton = screen.getByRole('button', { name: 'Continuar depois' }) as HTMLButtonElement;
  expect(continueButton.disabled).toBe(true);
  expect(laterButton.disabled).toBe(true);
  await user.click(continueButton);
  expect(actions.saveDraftStepAction).not.toHaveBeenCalled();

  act(() => {
    FakeXhr.instances[0]?.respond(
      200,
      JSON.stringify({ ok: true, data: { coverMediaId: 'm1', coverUrl: 'http://cdn/c.webp' } }),
    );
  });

  await waitFor(() => expect(continueButton.disabled).toBe(false));
  expect(laterButton.disabled).toBe(false);
});
