import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { ClubReadingMaterialViewDTO } from '@literaclubs/club';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ClubReadingMaterialsEditor } from '../../components/club-reading-materials-editor.component';
import { removeMaterialAction } from '../../data/club-reading.actions';
import { fileMaterial, linkMaterial } from '../mock/club-reading.mock';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../data/club-reading.actions', () => ({
  materialDownloadAction: vi.fn(),
  removeMaterialAction: vi.fn(),
}));

const removeMaterial = vi.mocked(removeMaterialAction);
const ROUTE = '/clubs/classicos-de-domingo/readings/memorias-postumas/materials';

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
  respond(status: number, body: string, contentType = 'application/json', responseURL = `http://localhost${ROUTE}`) {
    this.status = status;
    this.responseText = body;
    this.responseURL = responseURL;
    this.headers['content-type'] = contentType;
    this.onload?.();
  }
}

const originalXhr = globalThis.XMLHttpRequest;

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  FakeXhr.instances = [];
  globalThis.XMLHttpRequest = FakeXhr as unknown as typeof XMLHttpRequest;
  removeMaterial.mockReset();
  router.refresh.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
  globalThis.XMLHttpRequest = originalXhr;
});

function renderEditor(
  materials: ClubReadingMaterialViewDTO[] = [fileMaterial()],
  stageId: string | null = 'stage-2',
  disabled = false,
) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubReadingMaterialsEditor
        clubSlug="classicos-de-domingo"
        readingSlug="memorias-postumas"
        stageId={stageId}
        materials={materials}
        disabled={disabled}
      />
    </NextIntlClientProvider>,
  );
}

function pdf(name: string, bytes: number, type = 'application/pdf'): File {
  const file = new File(['%PDF'], name, { type });
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
}

test('a 12 MB file is refused in the browser, before anything is sent', async () => {
  renderEditor();

  await userEvent.upload(screen.getByLabelText('Arquivo do material'), pdf('mapa.pdf', 12 * 1024 * 1024));

  expect((await screen.findByRole('alert')).textContent).toBe('O arquivo é grande demais. Envie um de até 10 MB.');
  expect(FakeXhr.instances).toHaveLength(0);
});

test('a file of another type is refused in the browser', async () => {
  renderEditor();

  // The picker's `accept` would hide the file; a drop or another browser may still hand it over.
  await userEvent
    .setup({ applyAccept: false })
    .upload(screen.getByLabelText('Arquivo do material'), pdf('notas.docx', 1000, 'application/msword'));

  expect((await screen.findByRole('alert')).textContent).toBe(ptBR.errors.DOCUMENT_INVALID_TYPE);
  expect(FakeXhr.instances).toHaveLength(0);
});

test('an upload shows its percentage, sends the file with its stage and refreshes when saved', async () => {
  renderEditor();
  expect(
    screen.getByText('PDF, JPEG ou PNG, até 10 MB. Envie só o que você pode compartilhar com o clube.'),
  ).toBeTruthy();

  await userEvent.upload(screen.getByLabelText('Arquivo do material'), pdf('Mapa do Rio.pdf', 2_000_000));

  const request = FakeXhr.instances[0]!;
  expect(request.method).toBe('POST');
  expect(request.url).toBe(ROUTE);
  expect(request.body?.get('stageId')).toBe('stage-2');
  expect(request.body?.get('title')).toBe('Mapa do Rio');
  expect((request.body?.get('file') as File).name).toBe('Mapa do Rio.pdf');

  act(() => request.progress(50, 100));
  expect(screen.getByText('Enviando arquivo… 50%')).toBeTruthy();

  act(() => request.respond(200, JSON.stringify({ ok: true, data: { materialId: 'material-new' } })));
  await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  expect(screen.queryByText(/Enviando arquivo/)).toBeNull();
});

test('an answer that is not the route JSON (a redirect to sign in) is the generic error', async () => {
  renderEditor();

  await userEvent.upload(screen.getByLabelText('Arquivo do material'), pdf('mapa.pdf', 2_000_000));
  act(() =>
    FakeXhr.instances[0]!.respond(200, '<!doctype html><title>Entrar</title>', 'text/html', 'http://localhost/sign-in'),
  );

  expect((await screen.findByRole('alert')).textContent).toBe(ptBR.errors.DEFAULT_API_ERROR);
  expect(router.refresh).not.toHaveBeenCalled();
});

test('a refusal from the API shows its translated code with the parameters', async () => {
  renderEditor();

  await userEvent.upload(screen.getByLabelText('Arquivo do material'), pdf('mapa.pdf', 2_000_000));
  act(() =>
    FakeXhr.instances[0]!.respond(
      422,
      JSON.stringify({ ok: false, errors: ['CLUB_READING_MATERIAL_LIMIT'], details: [{ max: 20 }] }),
    ),
  );

  expect((await screen.findByRole('alert')).textContent).toBe(
    'Cada etapa, e a leitura inteira, aceita até 20 materiais.',
  );
});

test('"Adicionar link" saves a link on its own, with its title', async () => {
  renderEditor();

  await userEvent.click(screen.getByRole('button', { name: 'Adicionar link' }));
  await userEvent.type(screen.getByLabelText('Título'), 'Resenha no jornal');
  await userEvent.type(screen.getByLabelText('Link'), 'https://example.com/resenha');
  await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

  const request = FakeXhr.instances[0]!;
  expect(request.body?.get('url')).toBe('https://example.com/resenha');
  expect(request.body?.get('title')).toBe('Resenha no jornal');
  expect(request.body?.get('stageId')).toBe('stage-2');
  expect(request.body?.get('file')).toBeNull();
});

test('an invalid link is refused by the schema without sending', async () => {
  renderEditor();

  await userEvent.click(screen.getByRole('button', { name: 'Adicionar link' }));
  await userEvent.type(screen.getByLabelText('Título'), 'Resenha');
  await userEvent.type(screen.getByLabelText('Link'), 'example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

  expect(await screen.findByText(ptBR.errors.CLUB_READING_MATERIAL_URL_INVALID)).toBeTruthy();
  expect(FakeXhr.instances).toHaveLength(0);
});

test('a material is removed on its own and the page refreshes', async () => {
  removeMaterial.mockResolvedValue({ ok: true, data: null });
  renderEditor();

  await userEvent.click(screen.getByRole('button', { name: 'Remover Linha do tempo do Segundo Reinado' }));

  expect(removeMaterial).toHaveBeenCalledWith('classicos-de-domingo', 'memorias-postumas', 'material-timeline');
  expect(router.refresh).toHaveBeenCalled();
});

test('a stage not yet saved disables its materials with the reason', () => {
  renderEditor([], 'stage-new', true);

  expect(screen.getByText('Salve a etapa para adicionar materiais')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Enviar arquivo' }) as HTMLButtonElement).disabled).toBe(true);
});

test('an unsaved stage is disabled even with a stage id, and sends nothing', async () => {
  renderEditor([], null, true);

  expect(screen.getByText('Salve a etapa para adicionar materiais')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Adicionar link' }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByLabelText('Arquivo do material') as HTMLInputElement).disabled).toBe(true);
  expect(FakeXhr.instances).toHaveLength(0);
});

describe('the whole reading (no stage)', () => {
  test('a link is added without a stage id', async () => {
    renderEditor([], null);
    expect(screen.getByText('Nenhum material da leitura toda.')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Adicionar link' }));
    await userEvent.type(screen.getByLabelText('Título'), 'Machado e o defunto autor');
    await userEvent.type(screen.getByLabelText('Link'), 'https://example.com/podcast');
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

    const request = FakeXhr.instances[0]!;
    expect(request.url).toBe(ROUTE);
    expect(request.body?.get('url')).toBe('https://example.com/podcast');
    expect(request.body?.has('stageId')).toBe(false);

    act(() => request.respond(200, JSON.stringify({ ok: true, data: { materialId: 'material-podcast' } })));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });

  test('a file is uploaded without a stage id', async () => {
    renderEditor([], null);

    await userEvent.upload(screen.getByLabelText('Arquivo do material'), pdf('Glossário.pdf', 2_000_000));

    const request = FakeXhr.instances[0]!;
    expect(request.body?.has('stageId')).toBe(false);
    expect(request.body?.get('title')).toBe('Glossário');
    expect((request.body?.get('file') as File).name).toBe('Glossário.pdf');
  });

  test('a material of the whole reading is removed', async () => {
    removeMaterial.mockResolvedValue({ ok: true, data: null });
    renderEditor([linkMaterial()], null);

    await userEvent.click(screen.getByRole('button', { name: 'Remover Machado e o defunto autor' }));

    expect(removeMaterial).toHaveBeenCalledWith('classicos-de-domingo', 'memorias-postumas', 'material-podcast');
    expect(router.refresh).toHaveBeenCalled();
  });
});

test('"Adicionar vídeo" auto-selects live for youtube.com/live/, shows preview and sends kind=video and videoRole', async () => {
  renderEditor();

  await userEvent.click(screen.getByRole('button', { name: 'Adicionar vídeo' }));
  await userEvent.type(
    screen.getByLabelText('Link do vídeo ou transmissão'),
    'https://www.youtube.com/live/dQw4w9WgXcQ',
  );

  expect((screen.getByRole('radio', { name: 'Transmissão ao vivo' }) as HTMLInputElement).checked).toBe(true);
  expect(screen.getByRole('button', { name: /Reproduzir Pré-visualização do vídeo \(YouTube\)/ })).toBeTruthy();

  await userEvent.type(screen.getByLabelText('Título'), 'Live da etapa 2');
  await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

  const request = FakeXhr.instances[0]!;
  expect(request.body?.get('kind')).toBe('video');
  expect(request.body?.get('videoRole')).toBe('live');
  expect(request.body?.get('title')).toBe('Live da etapa 2');
  // v.resolver returns EmbeddedVideo.instance.value, canonicalizing /live/ to /watch?v=.
  expect(request.body?.get('url')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  expect(request.body?.get('stageId')).toBe('stage-2');
});

test('manual videoRole choice is preserved when pasting a /live/ URL afterwards', async () => {
  renderEditor();

  await userEvent.click(screen.getByRole('button', { name: 'Adicionar vídeo' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Gravação de encontro' }));
  await userEvent.type(
    screen.getByLabelText('Link do vídeo ou transmissão'),
    'https://www.youtube.com/live/dQw4w9WgXcQ',
  );

  expect((screen.getByRole('radio', { name: 'Gravação de encontro' }) as HTMLInputElement).checked).toBe(true);
});

test('an unsupported video link is refused in the browser without sending', async () => {
  renderEditor();

  await userEvent.click(screen.getByRole('button', { name: 'Adicionar vídeo' }));
  await userEvent.type(screen.getByLabelText('Link do vídeo ou transmissão'), 'https://example.com/video');
  await userEvent.type(screen.getByLabelText('Título'), 'Vídeo');
  await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

  expect(await screen.findByText(ptBR.errors.VIDEO_PROVIDER_UNSUPPORTED)).toBeTruthy();
  expect(FakeXhr.instances).toHaveLength(0);
});
