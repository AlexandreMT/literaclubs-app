'use client';

import type { ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import type { LibraryBookCardDTO, LibraryBookCardReadingDTO } from '@literaclubs/library';
import {
  bookReadingHref,
  formatReadingDate,
  openReadingIdOf,
  type LibraryFormatter,
} from '../data/library-display.util';
import { BookMenu } from './book-menu.component';
import { ResumeReadingButton } from './resume-reading-button.component';
import { ShelfRow } from './shelf-row.component';

export type BookListRowProps = {
  card: LibraryBookCardDTO;
  currentYear?: number;
  yearView?: boolean;
  menu?: ReactNode;
};

type BooksRowTranslator = ReturnType<typeof useTranslations<'library.books.row'>>;

/** Formats where the reader stopped on a paused reading (page / total or percent). */
export function pausedStoppedLabel(
  reading: LibraryBookCardReadingDTO | undefined,
  t: BooksRowTranslator,
  format: LibraryFormatter,
): string | null {
  const progress = reading?.progress;
  if (!progress) return null;
  if (progress.kind === 'page' && reading.totalPages !== undefined) {
    return t('stoppedPageOfTotal', {
      page: format.number(progress.value),
      total: format.number(reading.totalPages),
    });
  }
  if (progress.kind === 'page') {
    return t('stoppedPageOnly', { page: format.number(progress.value) });
  }
  return t('stoppedPercent', { percent: format.number(progress.value / 100, { style: 'percent' }) });
}

/** Formats progress on an active reading ("Página X de Y", "Página X", or "X%"). */
export function activeProgressLabel(
  reading: LibraryBookCardReadingDTO | undefined,
  t: BooksRowTranslator,
  format: LibraryFormatter,
): string | null {
  const progress = reading?.progress;
  if (!progress) return null;
  if (progress.kind === 'page' && reading.totalPages !== undefined) {
    return t('pageOfTotal', {
      page: format.number(progress.value),
      total: format.number(reading.totalPages),
    });
  }
  if (progress.kind === 'page') {
    return t('pageOnly', { page: format.number(progress.value) });
  }
  return format.number(progress.value / 100, { style: 'percent' });
}

function formatStatusDate(
  statusChangedAt: string | undefined,
  format: LibraryFormatter,
  currentYear: number,
): string | null {
  if (!statusChangedAt) return null;
  const parsed = new Date(statusChangedAt);
  if (Number.isNaN(parsed.getTime())) return null;
  const sameYear = format.dateTime(parsed, { year: 'numeric' }) === String(currentYear);
  return format.dateTime(
    parsed,
    sameYear ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' },
  );
}

/**
 * List-view row for `/library/books` (states 9 and 10 of `reading/estados-gerais.html`):
 * displays shelf and dates (or stopped page + "Retomar" for paused books) and `<BookMenu>`.
 */
export function BookListRow({
  card,
  currentYear = new Date().getUTCFullYear(),
  yearView = false,
  menu,
}: BookListRowProps) {
  const t = useTranslations('library.books.row');
  const tBooks = useTranslations('library.books');
  const tShelves = useTranslations('library.shelves.names');
  const format = useFormatter();

  const href = bookReadingHref(card.bookId, yearView ? card.reading?.number : undefined);
  const isPaused = !yearView && card.displayedShelf === 'paused';
  const openReadingId = openReadingIdOf(card, yearView);
  const resolvedMenu = menu ?? (
    <BookMenu
      bookId={card.bookId}
      displayedShelf={card.displayedShelf}
      openReadingId={openReadingId}
      title={card.title}
    />
  );

  const meta = buildRowMeta({ card, currentYear, yearView, t, tBooks, tShelves, format });
  const actions =
    isPaused && openReadingId ? <ResumeReadingButton readingId={openReadingId} title={card.title} /> : undefined;

  return <ShelfRow card={card} href={href} meta={meta} actions={actions} menu={resolvedMenu} />;
}

function buildRowMeta({
  card,
  currentYear,
  yearView,
  t,
  tBooks,
  tShelves,
  format,
}: {
  card: LibraryBookCardDTO;
  currentYear: number;
  yearView: boolean;
  t: BooksRowTranslator;
  tBooks: ReturnType<typeof useTranslations<'library.books'>>;
  tShelves: ReturnType<typeof useTranslations<'library.shelves.names'>>;
  format: LibraryFormatter;
}): ReactNode {
  if (yearView || card.displayedShelf === 'finished') {
    const rereadCount = yearView && card.reading && card.reading.number > 1 ? card.reading.number - 1 : 0;
    const dateText = formatFinishedDates(card, format, currentYear, t, tBooks('undated'));
    return (
      <>
        <span>{`${t('finished')} · ${dateText}`}</span>
        {rereadCount > 0 ? (
          <span className="inline-flex items-center rounded-sm border border-border bg-card px-1.5 py-0.5 text-xs text-secondary-foreground">
            {tBooks('rereadCount', { count: rereadCount })}
          </span>
        ) : null}
      </>
    );
  }

  if (card.displayedShelf === 'paused') {
    const since = formatStatusDate(card.reading?.statusChangedAt, format, currentYear);
    const stopped = pausedStoppedLabel(card.reading, t, format);
    const parts = [since ? t('pausedSince', { date: since }) : t('paused'), ...(stopped ? [stopped] : [])];
    return <span>{parts.join(' · ')}</span>;
  }

  if (card.displayedShelf === 'reading') {
    const since = card.reading?.startedOn
      ? t('readingSince', { date: formatReadingDate(card.reading.startedOn, format, currentYear) })
      : null;
    const progress = activeProgressLabel(card.reading, t, format);
    const parts = [t('reading'), ...(since ? [since] : []), ...(progress ? [progress] : [])];
    return <span>{parts.join(' · ')}</span>;
  }

  if (card.displayedShelf === 'abandoned') {
    const since = formatStatusDate(card.reading?.statusChangedAt, format, currentYear);
    const stopped = pausedStoppedLabel(card.reading, t, format);
    const parts = [since ? t('abandonedSince', { date: since }) : t('abandoned'), ...(stopped ? [stopped] : [])];
    return <span>{parts.join(' · ')}</span>;
  }

  return <span>{tShelves(card.displayedShelf)}</span>;
}

function formatFinishedDates(
  card: LibraryBookCardDTO,
  format: LibraryFormatter,
  currentYear: number,
  t: BooksRowTranslator,
  undatedLabel: string,
): string {
  if (!card.finishedOn) return undatedLabel;
  const end = formatReadingDate(card.finishedOn, format, currentYear);
  if (card.reading?.startedOn) {
    const start = formatReadingDate(card.reading.startedOn, format, currentYear);
    return t('finishedRange', { start, end });
  }
  return end;
}
