import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, test } from 'vitest';
import type { EmbeddedVideoViewDTO, VideoProvider } from '@literaclubs/shared';
import ptBR from '../../../../../../messages/pt-BR.json';
import { EmbeddedVideoPlayer } from '../../embedded-video-player.component';

const youtubeVideo: EmbeddedVideoViewDTO = {
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  provider: 'youtube' as VideoProvider,
  videoId: 'dQw4w9WgXcQ',
  embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
  watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
};

const vimeoVideo: EmbeddedVideoViewDTO = {
  url: 'https://vimeo.com/123456789',
  provider: 'vimeo' as VideoProvider,
  videoId: '123456789',
  embedUrl: 'https://player.vimeo.com/video/123456789?dnt=1',
  watchUrl: 'https://vimeo.com/123456789',
  thumbnailUrl: null,
};

const pandaVideo: EmbeddedVideoViewDTO = {
  url: 'https://player-vz-abc.tv.pandavideo.com.br/embed/?v=123e4567-e89b-12d3-a456-426614174000',
  provider: 'panda_video' as VideoProvider,
  videoId: '123e4567-e89b-12d3-a456-426614174000',
  embedUrl: 'https://player-vz-abc.tv.pandavideo.com.br/embed/?v=123e4567-e89b-12d3-a456-426614174000',
  watchUrl: null,
  thumbnailUrl: null,
};

function renderPlayer(props: React.ComponentProps<typeof EmbeddedVideoPlayer>) {
  return render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <EmbeddedVideoPlayer {...props} />
    </NextIntlClientProvider>,
  );
}

describe('EmbeddedVideoPlayer', () => {
  test('renders facade without iframe before click and mounts iframe with embedUrl and referrerPolicy after click', async () => {
    const { container } = renderPlayer({ video: youtubeVideo, title: 'Boas-vindas', badge: 'Transmissão ao vivo' });

    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByText('YouTube')).toBeTruthy();
    expect(screen.getByText('Transmissão ao vivo')).toBeTruthy();
    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe(youtubeVideo.thumbnailUrl);

    const external = screen.getByRole('link', { name: /Abrir no YouTube/ });
    expect(external.getAttribute('href')).toBe(youtubeVideo.watchUrl);
    expect(external.getAttribute('target')).toBe('_blank');
    expect(external.getAttribute('rel')).toBe('noopener noreferrer');

    await userEvent.click(screen.getByRole('button', { name: 'Reproduzir Boas-vindas (YouTube)' }));

    const iframe = container.querySelector('iframe');
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute('src')).toBe(youtubeVideo.embedUrl);
    expect(iframe?.getAttribute('title')).toBe('Boas-vindas');
    expect(iframe?.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
    expect(iframe?.hasAttribute('allowfullscreen')).toBe(true);
  });

  test('renders editorial surface for Vimeo with external link and omits external link for Panda Video', () => {
    const { container, rerender } = renderPlayer({ video: vimeoVideo, title: 'Aula 1' });
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('Vimeo')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Abrir no Vimeo/ }).getAttribute('href')).toBe(vimeoVideo.watchUrl);

    rerender(
      <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
        <EmbeddedVideoPlayer video={pandaVideo} title="Aula 2" />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText('Panda Video')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  test('initialPlaying mounts the iframe immediately and resets when embedUrl changes', () => {
    const { container, rerender } = renderPlayer({ video: youtubeVideo, title: 'Live', initialPlaying: true });
    expect(container.querySelector('iframe')?.getAttribute('src')).toBe(youtubeVideo.embedUrl);

    rerender(
      <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
        <EmbeddedVideoPlayer video={vimeoVideo} title="Outro" initialPlaying={false} />
      </NextIntlClientProvider>,
    );
    expect(container.querySelector('iframe')).toBeNull();
  });
});
