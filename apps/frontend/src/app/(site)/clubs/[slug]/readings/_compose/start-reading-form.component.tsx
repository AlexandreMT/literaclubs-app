'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { ClubReadingStageEditor, suggestNextDiscussion, todayIn, type ClubReadingStageDraft } from '@/modules/club';
import { startReadingAction } from '@/modules/club/data/club-reading.actions';
import { BookCover } from '@/shared/components/ui/book-cover.component';
import { cn } from '@/shared/lib/class-name.util';
import { clubReadingRoute } from '@/shared/routes.constant';
import { FOCUS_CLASS } from '@/shared/template';
import type { ClubPickedBook } from './club-book-search.actions';
import { ClubBookSearch } from './club-book-search.component';

export type StartReadingFormProps = {
  clubSlug: string;
  /** The club's zone: today and the discussion are read in it. */
  timeZone: string;
  meetingCadence: string | null;
};

/**
 * Starting a club reading (state "começar uma leitura" of `club-reading/b-criador.html`): the catalog search, then
 * stage 1 in edit with "Início da leitura" (today in the club zone), the whole book and the discussion the cadence
 * suggests. Nothing reaches the server before "Salvar e publicar", which creates the reading and opens its page.
 */
export function StartReadingForm({ clubSlug, timeZone, meetingCadence }: StartReadingFormProps) {
  const t = useTranslations('club.reading.start');
  const tEdit = useTranslations('club.reading.edit');
  const tPage = useTranslations('club.reading.page');
  const format = useFormatter();
  const router = useRouter();
  const [book, setBook] = useState<ClubPickedBook | null>(null);

  // The page may stay mounted and hidden: leaving it discards the chosen book.
  useEffect(() => () => setBook(null), []);

  if (book === null) {
    return (
      <section aria-label={t('title')} className="surface-paper mt-6 rounded-sm p-5">
        <p className="mb-4 text-sm text-muted-foreground">{t('description')}</p>
        <ClubBookSearch onPick={setBook} />
      </section>
    );
  }

  const startsOn = todayIn(timeZone);
  const suggestion = suggestNextDiscussion(meetingCadence, null, startsOn);
  const draft: ClubReadingStageDraft = {
    pageFrom: '1',
    pageTo: book.pageCount === null ? '' : String(book.pageCount),
    chapterFrom: '',
    chapterTo: '',
    discussionDate: suggestion?.date ?? '',
    discussionTime: suggestion?.time ?? '',
    startsOn,
  };
  const details = [
    book.authors.length > 0 ? format.list(book.authors) : null,
    book.pageCount === null ? null : tPage('pages', { count: book.pageCount }),
  ].filter((part): part is string => part !== null);

  return (
    <div className="mt-6 grid gap-4">
      <section aria-label={t('chosen')} className="surface-paper flex items-center gap-3 rounded-sm p-4">
        <BookCover title={book.title} authors={book.authors} coverUrl={book.coverUrl ?? undefined} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="overline-label text-[0.625rem] leading-[1.2] text-muted-foreground">{t('chosen')}</p>
          <h2 className="mt-1 text-base leading-[1.3] tracking-[-0.01em]">{book.title}</h2>
          {details.length > 0 ? <p className="mt-0.5 text-sm text-muted-foreground">{details.join(' · ')}</p> : null}
        </div>
        <button
          type="button"
          onClick={() => setBook(null)}
          className={cn(
            'shrink-0 cursor-pointer rounded-sm text-sm text-muted-foreground underline underline-offset-4 transition-[opacity,background-color,color] duration-150 hover:text-foreground',
            FOCUS_CLASS,
          )}
        >
          {t('otherBook')}
        </button>
      </section>

      <div className="surface-paper section-open rounded-sm p-5 md:p-6">
        <ClubReadingStageEditor
          clubSlug={clubSlug}
          readingSlug={null}
          position={1}
          current={false}
          stage={null}
          draft={draft}
          manage={{ totalPages: book.pageCount, timeZone, readingStartsOn: startsOn, removable: false }}
          discussionHint={suggestion === null ? null : tEdit('suggestedHint', { cadence: meetingCadence ?? 'other' })}
          onClose={() => setBook(null)}
          publish={{
            label: t('publish'),
            pendingLabel: t('publishing'),
            hint: t('splitHint'),
            save: async ({ stage, startsOn: start }) => {
              const result = await startReadingAction(clubSlug, {
                workId: book.workId,
                editionId: book.editionId,
                startsOn: start,
                firstStage: stage,
              });
              if (result.ok) router.push(clubReadingRoute(clubSlug, result.data.slug));
              return result;
            },
          }}
        />
      </div>
    </div>
  );
}
