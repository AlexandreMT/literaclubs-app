'use client';

import { useId, useState } from 'react';
import { FileText, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ClubReadingStageStatus, ClubReadingStageViewDTO } from '@literaclubs/club';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { chaptersOf } from '../data/club-reading-display.util';
import { useReadingDates } from '../hooks/use-reading-dates';
import { ClubReadingMaterialRow } from './club-reading-material-row.component';

export type ClubReadingStageSectionProps = {
  clubSlug: string;
  readingSlug: string;
  stage: ClubReadingStageViewDTO;
  /** A concluded reading opens every stage, with no toggle and no lock. */
  concluded: boolean;
};

/**
 * One stage of the reading: number, excerpt as the title, pages, dates and discussion below. The current stage
 * comes open with its materials; a discussed one shows its count and opens on demand; one ahead shows the lock
 * (and, to a manager, the materials already added, each marked with the day it opens).
 */
export function ClubReadingStageSection({ clubSlug, readingSlug, stage, concluded }: ClubReadingStageSectionProps) {
  const t = useTranslations('club.reading.page.stage');
  const dates = useReadingDates();
  const bodyId = useId();
  const [open, setOpen] = useState(false);
  const status: `${ClubReadingStageStatus}` = stage.status;
  const { materials } = stage;
  const chapters = chaptersOf(stage);
  const pages = t('titlePages', { from: stage.pageFrom, to: stage.pageTo });
  const details = [
    chapters === null ? null : pages,
    dates.range(stage.startsOn, stage.discussionLocal.date),
    t('discussion', { when: dates.dayAtTime(stage.discussionAt) }),
  ].filter((part): part is string => part !== null);
  const togglable = status === 'discussed' && !concluded && materials !== null && stage.materialCount > 0;
  const showsBody =
    materials !== null &&
    (concluded ||
      status === 'current' ||
      (status === 'discussed' && open) ||
      (status === 'upcoming' && materials.length > 0));
  const locked = status === 'upcoming' && !concluded;

  return (
    <li
      data-position={stage.position}
      aria-current={status === 'current' ? 'step' : undefined}
      className={cn(
        'rounded-sm p-5 md:p-6',
        status === 'upcoming' ? 'stage-upcoming border' : 'surface-paper',
        status === 'current' && 'stage-current',
      )}
    >
      <div className="grid grid-cols-[2rem_1fr_auto] items-baseline gap-x-3 gap-y-0.5">
        <span
          className={cn(
            'font-display text-2xl leading-none font-semibold',
            status === 'current' ? 'text-wine' : 'text-muted-foreground',
          )}
        >
          {stage.position}
        </span>
        <h2 className="text-lg">{chapters === null ? pages : t('titleChapters', chapters)}</h2>
        {status === 'current' ? (
          <span className="tag-current rounded-sm px-2 py-1 text-xs">{t('now')}</span>
        ) : status === 'discussed' ? (
          <span className="rounded-sm bg-secondary px-2 py-1 text-xs text-secondary-foreground">{t('discussed')}</span>
        ) : (
          <span className="text-xs text-muted-foreground">{t('upcoming')}</span>
        )}
        <p className="col-[2/-1] text-sm text-muted-foreground">{details.join(' · ')}</p>
      </div>

      {showsBody ? (
        <div id={bodyId} className="mt-5 sm:pl-11">
          <section aria-labelledby={`${bodyId}-materials`}>
            <h3 id={`${bodyId}-materials`} className="mb-3 text-base">
              {t('materials')}
            </h3>
            {materials.length > 0 ? (
              <ul>
                {materials.map((material) => (
                  <ClubReadingMaterialRow
                    key={material.id}
                    clubSlug={clubSlug}
                    readingSlug={readingSlug}
                    material={material}
                  />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t('noMaterials')}</p>
            )}
          </section>
        </div>
      ) : null}

      {togglable || locked ? (
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 sm:pl-11">
          {togglable ? (
            <>
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <FileText className="size-3.5" aria-hidden />
                {t('materialCount', { count: stage.materialCount })}
              </span>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={open ? bodyId : undefined}
                onClick={() => setOpen((current) => !current)}
                className={cn(
                  'cursor-pointer rounded-sm text-sm text-primary underline underline-offset-2 transition-[opacity,background-color,color] duration-150 hover:text-foreground',
                  FOCUS_CLASS,
                )}
              >
                {open ? t('close') : t('open')}
              </button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Lock className="size-3.5" aria-hidden />
              {t('locked', { date: dates.day(stage.commentsOpenOn) })}
            </span>
          )}
        </div>
      ) : null}
    </li>
  );
}
