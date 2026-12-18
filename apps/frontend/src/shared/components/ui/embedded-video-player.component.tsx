'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ExternalLink, Play, Video } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { EmbeddedVideoViewDTO, VideoProvider } from '@literaclubs/shared';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';

export type EmbeddedVideoPlayerProps = {
  video: EmbeddedVideoViewDTO;
  title: string;
  badge?: string;
  initialPlaying?: boolean;
  className?: string;
};

const IFRAME_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';

/**
 * Click-to-load 16:9 embedded video player. Shows a lightweight facade (thumbnail or editorial surface) until the
 * user activates playback, avoiding third-party scripts on initial load.
 */
export function EmbeddedVideoPlayer({
  video,
  title,
  badge,
  initialPlaying = false,
  className,
}: EmbeddedVideoPlayerProps) {
  const t = useTranslations('components.videoPlayer');
  const [playState, setPlayState] = useState(() => ({ embedUrl: video.embedUrl, playing: initialPlaying }));
  const [failedThumb, setFailedThumb] = useState<string | null>(null);

  if (playState.embedUrl !== video.embedUrl) {
    setPlayState({ embedUrl: video.embedUrl, playing: initialPlaying });
  }

  const playing = playState.playing;
  const providerKey = video.provider as `${VideoProvider}`;
  const providerName = t(`providers.${providerKey}`);
  const thumbnailUrl = video.thumbnailUrl !== null && failedThumb !== video.thumbnailUrl ? video.thumbnailUrl : null;

  return (
    <div className={cn('space-y-2', className)}>
      <div className="relative aspect-video w-full overflow-hidden rounded-sm border bg-secondary/60">
        {playing ? (
          <iframe
            src={video.embedUrl}
            title={title}
            referrerPolicy="strict-origin-when-cross-origin"
            allow={IFRAME_ALLOW}
            allowFullScreen
            className="size-full border-0"
          />
        ) : (
          <button
            type="button"
            aria-label={t('playAriaLabel', { title, provider: providerName })}
            onClick={() => setPlayState({ embedUrl: video.embedUrl, playing: true })}
            className={cn(
              'group relative flex size-full cursor-pointer items-center justify-center text-left',
              FOCUS_CLASS,
            )}
          >
            {thumbnailUrl !== null ? (
              <>
                <Image
                  src={thumbnailUrl}
                  alt=""
                  fill
                  unoptimized
                  loading="lazy"
                  decoding="async"
                  sizes="(min-width: 768px) 48rem, 100vw"
                  onError={() => setFailedThumb(thumbnailUrl)}
                  className="object-cover"
                />
                <span
                  aria-hidden="true"
                  className="absolute inset-0 bg-ink/35 transition-colors group-hover:bg-ink/45"
                />
              </>
            ) : (
              <span aria-hidden="true" className="flex flex-col items-center gap-2 text-muted-foreground/70">
                <Video className="size-8" />
              </span>
            )}

            <span className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
              <span className="rounded-sm bg-ink/80 px-2 py-0.5 text-xs font-medium text-background">
                {providerName}
              </span>
              {badge ? (
                <span className="rounded-sm bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                  {badge}
                </span>
              ) : null}
            </span>

            <span
              aria-hidden="true"
              className="relative z-10 inline-flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lift transition-transform duration-150 group-hover:scale-105"
            >
              <Play className="ml-0.5 size-6 fill-current" />
            </span>
          </button>
        )}
      </div>

      {video.watchUrl !== null ? (
        <div className="flex justify-end">
          <a
            href={video.watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              'inline-flex items-center gap-1 rounded-sm text-xs text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground',
              FOCUS_CLASS,
            )}
          >
            <span>{t('openExternal', { provider: providerName })}</span>
            <ExternalLink className="size-3" aria-hidden />
          </a>
        </div>
      ) : null}
    </div>
  );
}
