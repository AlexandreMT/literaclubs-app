'use client';

import { useId, useState, useTransition, type ReactNode } from 'react';
import { FileText, Link2, Play, Radio, Video } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ClubReadingMaterialViewDTO } from '@literaclubs/club';
import { EmbeddedVideoPlayer } from '@/shared/components/ui/embedded-video-player.component';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { materialDownloadAction } from '../data/club-reading.actions';
import { documentTypeLabel } from '../data/club-reading-display.util';
import { clubReadingErrorMessage } from '../data/club-reading-error.util';
import { formatDocumentSize } from '../data/club-reading-schedule.util';
import { useReadingDates } from '../hooks/use-reading-dates';

export type ClubReadingMaterialRowProps = {
  clubSlug: string;
  readingSlug: string;
  material: ClubReadingMaterialViewDTO;
  /** What follows the row on its right, such as the manager's remove button. */
  trailing?: ReactNode;
};

const ROW_CLASS = cn(
  'flex w-full cursor-pointer items-center gap-3 rounded-sm text-left disabled:cursor-not-allowed disabled:opacity-60',
  FOCUS_CLASS,
);

/**
 * A material: a link opens in a new tab; a video expands an inline click-to-load player; a file asks the server for a
 * short-lived address and goes there. The line below reads "PDF, 1,2 MB · Lúcia Ramos", with the description first
 * when there is one.
 */
export function ClubReadingMaterialRow({ clubSlug, readingSlug, material, trailing }: ClubReadingMaterialRowProps) {
  const t = useTranslations('club.reading.page.material');
  const locale = useLocale();
  const dates = useReadingDates();
  const playerId = useId();
  const [videoOpen, setVideoOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const video = material.kind === 'video' ? material.video : null;
  const isVideo = video !== null;
  const roleBadge = isVideo && material.videoRole !== null ? t(`video.roles.${material.videoRole}`) : null;
  const size = (bytes: number) => formatDocumentSize(bytes, locale);
  const meta = [
    material.description,
    material.file === null
      ? null
      : t('file', { type: documentTypeLabel(material.file.mimeType), size: size(material.file.byteSize) }),
    material.addedBy.name,
  ]
    .filter((part): part is string => part !== null && part !== '')
    .join(' · ');

  const content = (
    <>
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-sm border bg-background text-muted-foreground">
        {material.kind === 'link' ? (
          <Link2 className="size-4" aria-hidden />
        ) : isVideo ? (
          material.videoRole === 'live' ? (
            <Radio className="size-4" aria-hidden />
          ) : material.videoRole === 'recording' ? (
            <Video className="size-4" aria-hidden />
          ) : (
            <Play className="size-4" aria-hidden />
          )
        ) : (
          <FileText className="size-4" aria-hidden />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-primary underline underline-offset-[3px]">{material.title}</span>
          {roleBadge !== null ? (
            <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-xs text-secondary-foreground no-underline">
              {roleBadge}
            </span>
          ) : null}
        </span>
        {meta !== '' ? <span className="mt-0.5 block text-xs text-muted-foreground">{meta}</span> : null}
      </span>
    </>
  );

  function openFile() {
    setError(null);
    startTransition(async () => {
      const result = await materialDownloadAction(clubSlug, readingSlug, material.id);
      if (result.ok) {
        window.location.assign(result.data.url);
        return;
      }
      setError(clubReadingErrorMessage(result, { date: dates.day, size }));
    });
  }

  return (
    <li className="border-t py-2.5 first:border-t-0 first:pt-0">
      <div className="flex items-center gap-3">
        {material.kind === 'link' && material.url !== null ? (
          <a href={material.url} target="_blank" rel="noopener noreferrer" className={ROW_CLASS}>
            {content}
            <span className="sr-only">{t('newTab')}</span>
          </a>
        ) : isVideo ? (
          <button
            type="button"
            aria-expanded={videoOpen}
            aria-controls={videoOpen ? playerId : undefined}
            onClick={() => setVideoOpen((current) => !current)}
            className={ROW_CLASS}
          >
            {content}
            <span className="sr-only">{videoOpen ? t('video.hide') : t('video.watch')}</span>
          </button>
        ) : (
          <button type="button" onClick={openFile} disabled={pending} className={ROW_CLASS}>
            {content}
          </button>
        )}
        {material.availableOn !== null ? (
          <span className="shrink-0 rounded-sm bg-secondary px-2 py-1 text-xs text-secondary-foreground">
            {t('availableFrom', { date: dates.day(material.availableOn) })}
          </span>
        ) : null}
        {trailing}
      </div>
      {video !== null && videoOpen ? (
        <div id={playerId} className="mt-3">
          <EmbeddedVideoPlayer video={video} title={material.title} badge={roleBadge ?? undefined} initialPlaying />
        </div>
      ) : null}
      {error !== null ? (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </li>
  );
}
