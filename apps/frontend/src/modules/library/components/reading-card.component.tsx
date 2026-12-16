import type { ReactNode } from 'react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import type { LibraryBookCardDTO } from '@literaclubs/library';
import { Button } from '@/shared/components/ui/button';
import { FOCUS_CLASS } from '@/shared/template';
import { bookPageHref, formatReadingDate, progressPercentOf } from '../data/library-display.util';
import { BookCover } from '@/shared/components/ui/book-cover.component';
import { FinishReadingDialog } from './finish-reading-dialog.component';
import { ProgressPopover } from './progress-popover.component';

export type ReadingCardProps = {
  card: LibraryBookCardDTO;
  currentYear: number;
  menu?: ReactNode;
  actions?: ReactNode;
};

/** Currently-reading card (`.a-now` in `a-prateleiras.html`) with progress bar and link to `/library/books/[bookId]`. */
export function ReadingCard({ card, currentYear, menu, actions }: ReadingCardProps) {
  const t = useTranslations('library.shelves.reading');
  const tActions = useTranslations('library.book.actions');
  const format = useFormatter();
  const href = bookPageHref(card.bookId);
  const reading = card.reading;
  const progress = reading?.progress;
  const totalPages = reading?.totalPages;
  const percent = progressPercentOf(progress, totalPages);
  const resolvedActions =
    actions ??
    (reading ? (
      <>
        <ProgressPopover
          readingId={reading.readingId}
          progress={reading.progress}
          totalPages={reading.totalPages}
          align="start"
        />
        <FinishReadingDialog
          bookId={card.bookId}
          title={card.title}
          openReadingId={reading.readingId}
          trigger={
            <Button type="button" size="sm">
              {tActions('finish')}
            </Button>
          }
        />
      </>
    ) : null);

  return (
    <article className="surface-paper flex gap-4 rounded-sm p-5">
      <Link href={href} tabIndex={-1} aria-hidden="true" className={`shrink-0 ${FOCUS_CLASS}`}>
        <BookCover title={card.title} authors={card.authors} coverUrl={card.coverUrl} size="lg" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-lg leading-[1.3] tracking-[-0.01em]">
              <Link href={href} className={`transition-colors duration-150 hover:text-primary ${FOCUS_CLASS}`}>
                {card.title}
              </Link>
            </h3>
            {card.authors.length > 0 ? (
              <p className="mt-0.5 text-sm text-muted-foreground">{format.list(card.authors)}</p>
            ) : null}
          </div>
          {menu ? <div className="shrink-0">{menu}</div> : null}
        </div>

        {reading?.startedOn ? (
          <p className="mt-1.5 text-xs text-muted-foreground">
            {t('startedSince', { date: formatReadingDate(reading.startedOn, format, currentYear) })}
          </p>
        ) : null}

        <div className="mt-auto pt-3.5">
          <div
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t('progressLabel')}
          >
            <span className="block h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between gap-2 text-xs text-muted-foreground tabular-nums">
            <span>
              <ProgressSummary progress={progress} totalPages={totalPages} />
            </span>
            <span>{format.number(percent / 100, { style: 'percent' })}</span>
          </div>
        </div>

        {resolvedActions ? <div className="mt-3.5 flex flex-wrap gap-2">{resolvedActions}</div> : null}
      </div>
    </article>
  );
}

function ProgressSummary({
  progress,
  totalPages,
}: {
  progress?: NonNullable<LibraryBookCardDTO['reading']>['progress'];
  totalPages?: number;
}) {
  const t = useTranslations('library.shelves.reading');
  const format = useFormatter();

  if (progress?.kind === 'page' && totalPages !== undefined) {
    return t.rich('pageOfTotal', {
      page: format.number(progress.value),
      total: format.number(totalPages),
      b: (chunks) => <b className="font-semibold text-foreground">{chunks}</b>,
    });
  }

  if (progress?.kind === 'page') {
    return t.rich('pageOnly', {
      page: format.number(progress.value),
      b: (chunks) => <b className="font-semibold text-foreground">{chunks}</b>,
    });
  }

  if (progress === undefined && totalPages !== undefined) {
    return t.rich('pageOfTotal', {
      page: format.number(0),
      total: format.number(totalPages),
      b: (chunks) => <b className="font-semibold text-foreground">{chunks}</b>,
    });
  }

  return t('progressPercent');
}
