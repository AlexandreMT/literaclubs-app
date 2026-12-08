'use client';

import { useId } from 'react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import type { BookPageReadingDTO } from '@literaclubs/library';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS, QUIET_LINK_CLASS } from '@/shared/template';
import { bookReadingHref, formatReadingDate, type LibraryFormatter } from '../data/library-display.util';
import { PastReadingDialog } from './past-reading-dialog.component';

export type ReadingsListProps = {
  bookId: string;
  readings: readonly BookPageReadingDTO[];
  selectedReadingId?: string;
  currentYear: number;
};

type ListTranslator = ReturnType<typeof useTranslations<'library.book.list'>>;

function formatReadingPeriodLabel(
  reading: BookPageReadingDTO,
  format: LibraryFormatter,
  currentYear: number,
  t: ListTranslator,
): string {
  if (reading.isUndated) {
    return t('undated');
  }
  if (reading.startedOn && reading.finishedOn) {
    return t('dateRange', {
      start: formatReadingDate(reading.startedOn, format, currentYear),
      end: formatReadingDate(reading.finishedOn, format, currentYear),
    });
  }
  if (reading.startedOn) {
    return t('startedSince', { date: formatReadingDate(reading.startedOn, format, currentYear) });
  }
  if (reading.finishedOn) {
    return formatReadingDate(reading.finishedOn, format, currentYear);
  }
  return t('undated');
}

function buildReadingMeta(reading: BookPageReadingDTO, format: LibraryFormatter, t: ListTranslator): string {
  const parts: string[] = [];

  if (reading.status === 'reading') {
    parts.push(t('status.reading'));
  } else if (reading.status === 'paused') {
    parts.push(t('status.paused'));
  } else if (reading.status === 'abandoned') {
    parts.push(t('status.abandoned'));
  } else if (reading.number > 1) {
    parts.push(t('reread'));
  } else if (!reading.clubId) {
    parts.push(t('individual'));
  }

  if (reading.clubId) {
    parts.push(t('withClub'));
  }

  if (reading.rating !== undefined) {
    parts.push(t('rating', { rating: format.number(reading.rating) }));
  }

  return parts.join(' · ');
}

/**
 * "Leituras deste livro" history panel (`a-livro.html` + state 7 of `a-estados.html`):
 * displays readings newest-first with ordinal number, period, club/rating meta, `"Ver"` link setting `?reading=N`,
 * and `"Registrar uma leitura antiga"` trigger opening `PastReadingDialog`.
 */
export function ReadingsList({ bookId, readings, selectedReadingId, currentYear }: ReadingsListProps) {
  const t = useTranslations('library.book.list');
  const format = useFormatter();
  const headingId = useId();
  const orderedDesc = [...readings].sort((a, b) => b.number - a.number);

  return (
    <section className="surface-paper rounded-sm p-5" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h2 id={headingId} className="text-lg">
          {t('title')}
          <span className="ml-1.5 font-sans text-sm font-normal tracking-normal text-muted-foreground">
            {format.number(readings.length)}
          </span>
        </h2>
      </div>

      <div className="mt-3">
        {orderedDesc.length > 0 ? (
          <ol className="m-0 list-none p-0">
            {orderedDesc.map((reading, index) => {
              const isCurrent = reading.readingId === selectedReadingId;
              const period = formatReadingPeriodLabel(reading, format, currentYear, t);
              const meta = buildReadingMeta(reading, format, t);

              return (
                <li
                  key={reading.readingId}
                  className={cn(
                    'flex items-baseline gap-3 text-sm',
                    index === 0 ? 'pb-2.5' : 'border-t border-border py-2.5',
                    orderedDesc.length === 1 && 'pb-0',
                  )}
                >
                  <span
                    className={cn(
                      'min-w-6 font-display font-semibold',
                      isCurrent ? 'text-wine' : 'text-muted-foreground',
                    )}
                  >
                    {t('ordinalShort', { number: reading.number })}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="m-0">{period}</p>
                    {meta ? <p className="mt-0.5 text-xs text-muted-foreground">{meta}</p> : null}
                  </div>
                  {!isCurrent ? (
                    <Link
                      href={bookReadingHref(bookId, reading.number)}
                      className={cn('shrink-0 text-xs', QUIET_LINK_CLASS)}
                    >
                      {t('view')}
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        )}

        <PastReadingDialog
          bookId={bookId}
          trigger={
            <button
              type="button"
              className={cn(
                'mt-3 cursor-pointer text-sm text-primary underline underline-offset-4 transition-opacity duration-150 hover:opacity-90',
                FOCUS_CLASS,
              )}
            >
              {t('recordPast')}
            </button>
          }
        />
      </div>
    </section>
  );
}
