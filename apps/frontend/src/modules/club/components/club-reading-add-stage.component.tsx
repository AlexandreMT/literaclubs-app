'use client';

import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ClubReadingViewDTO } from '@literaclubs/club';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { suggestNextDiscussion, suggestNextPages } from '../data/club-reading-schedule.util';
import { useReadingDates } from '../hooks/use-reading-dates';
import { ClubReadingStageEditor, type ClubReadingStageDraft } from './club-reading-stage-editor.component';

export type ClubReadingAddStageProps = { reading: ClubReadingViewDTO };

/**
 * The dashed "Adicionar etapa" at the end of the stages, with the next discussion the club's cadence suggests.
 * It opens a new stage in place, from the page after the last stage to the end of the book.
 */
export function ClubReadingAddStage({ reading }: ClubReadingAddStageProps) {
  const t = useTranslations('club.reading.edit');
  const dates = useReadingDates();
  const [open, setOpen] = useState(false);

  // The page may stay mounted and hidden: leaving it discards the new stage's draft.
  useEffect(() => () => setOpen(false), []);
  const last = reading.stages.at(-1);
  const position = reading.stages.length + 1;
  const pages = suggestNextPages(last?.pageTo ?? null, reading.book.totalPages);
  const suggestion = suggestNextDiscussion(reading.meetingCadence, last?.discussionLocal ?? null, reading.startsOn);
  const cadence = reading.meetingCadence ?? 'other';

  if (open) {
    const draft: ClubReadingStageDraft = {
      pageFrom: String(pages.pageFrom),
      pageTo: pages.pageTo === null ? '' : String(pages.pageTo),
      chapterFrom: '',
      chapterTo: '',
      discussionDate: suggestion?.date ?? '',
      discussionTime: suggestion?.time ?? last?.discussionLocal.time ?? '',
      startsOn: reading.startsOn,
    };
    return (
      <li data-position={position} className="surface-paper section-open rounded-sm p-5 md:p-6">
        <ClubReadingStageEditor
          clubSlug={reading.clubSlug}
          readingSlug={reading.slug}
          readingUpdatedAt={reading.updatedAt}
          position={position}
          current={false}
          stage={null}
          draft={draft}
          manage={{
            totalPages: reading.book.totalPages,
            timeZone: reading.timeZone,
            readingStartsOn: reading.startsOn,
            removable: false,
          }}
          discussionHint={suggestion === null ? null : t('suggestedHint', { cadence })}
          onClose={() => setOpen(false)}
        />
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'flex w-full cursor-pointer items-center justify-center gap-2 rounded-sm border border-dashed border-muted-foreground p-4 text-sm text-foreground transition-[opacity,background-color,color] duration-150 hover:bg-muted',
          FOCUS_CLASS,
        )}
      >
        <Plus className="size-4 shrink-0" aria-hidden />
        <span>
          {t('add.label')}
          {suggestion !== null ? (
            <small className="block text-xs text-muted-foreground">
              {t('add.suggestion', { date: dates.day(suggestion.date), cadence })}
            </small>
          ) : null}
        </span>
      </button>
    </li>
  );
}
