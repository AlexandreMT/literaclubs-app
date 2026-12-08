'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Users } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { BookPageReadingDTO } from '@literaclubs/library';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { bookPageHref, formatReadingDate, progressPercentOf } from '../data/library-display.util';
import { ProgressPopover } from './progress-popover.component';
import { ReadingForm, type EditionPickerActions } from './reading-form.component';

export type ReadingBlockProps = {
  bookId: string;
  workId: string;
  reading: BookPageReadingDTO;
  isLatest: boolean;
  currentYear: number;
  editionPicker: EditionPickerActions;
  clubField?: ReactNode;
  rating?: ReactNode;
  onReadingDeleted?: () => void;
};

const MS_PER_DAY = 86_400_000;

function parseFullDayUtc(value?: string): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function durationDaysOf(startedOn?: string, finishedOn?: string): number | null {
  const start = parseFullDayUtc(startedOn);
  const finish = parseFullDayUtc(finishedOn);
  if (start === null || finish === null || finish < start) return null;
  return Math.round((finish - start) / MS_PER_DAY);
}

/**
 * Selected reading sidebar block (`a-livro.html` + states 2 & 9 of `reading/a-estados.html`):
 * displays reading dates, duration, progress bar + `ProgressPopover`, club/individual info,
 * optional `rating` slot, `"Voltar para a leitura mais recente"` when viewing an earlier reading,
 * and swaps inline to `ReadingForm` when `"Editar"` is clicked.
 */
export function ReadingBlock({
  bookId,
  workId,
  reading,
  isLatest,
  currentYear,
  editionPicker,
  clubField,
  rating,
  onReadingDeleted,
}: ReadingBlockProps) {
  const t = useTranslations('library.book.reading');
  const format = useFormatter();
  const router = useRouter();
  const headingId = useId();

  const readingKey = `${reading.readingId}:${reading.number}`;
  const [trackedKey, setTrackedKey] = useState(readingKey);
  const [isEditing, setIsEditing] = useState(false);

  if (trackedKey !== readingKey) {
    setTrackedKey(readingKey);
    setIsEditing(false);
  }

  // Next keeps pages mounted inside a hidden <Activity>; exit edit mode when leaving the page.
  useEffect(
    () => () => {
      setIsEditing(false);
    },
    [],
  );

  if (isEditing) {
    return (
      <ReadingForm
        bookId={bookId}
        workId={workId}
        reading={reading}
        editionPicker={editionPicker}
        clubField={clubField}
        onCancel={() => setIsEditing(false)}
        onSaved={() => setIsEditing(false)}
        onDeleted={() => {
          setIsEditing(false);
          if (onReadingDeleted) {
            onReadingDeleted();
          } else {
            router.replace(bookPageHref(bookId));
            router.refresh();
          }
        }}
      />
    );
  }

  const showProgressBar = reading.status === 'reading' || reading.status === 'paused' || reading.progress !== undefined;
  const percent = progressPercentOf(reading.progress, reading.totalPages);
  const durationDays = durationDaysOf(reading.startedOn, reading.finishedOn);
  const pagesPerDay =
    durationDays !== null && durationDays > 0 && reading.totalPages !== undefined
      ? Math.max(1, Math.round(reading.totalPages / durationDays))
      : null;

  return (
    <section className="surface-paper rounded-sm p-5" aria-labelledby={headingId}>
      <p className="overline-label text-muted-foreground">{isLatest ? t('currentOverline') : t('previousOverline')}</p>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-4">
        <h2 id={headingId} className="text-lg">
          {t('title', { number: reading.number })}
        </h2>
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto p-0 text-sm"
          onClick={() => setIsEditing(true)}
        >
          {t('edit')}
        </Button>
      </div>

      <div className="mt-3">
        {showProgressBar ? (
          <div>
            <div
              className="h-1.5 overflow-hidden rounded-sm bg-muted"
              role="progressbar"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={t('progressLabel')}
            >
              <span className="block h-full bg-accent" style={{ width: `${percent}%` }} />
            </div>
            {reading.progress || reading.status === 'reading' ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                <span>
                  {reading.progress?.kind === 'page' && reading.totalPages !== undefined
                    ? t('pageOfTotal', {
                        page: format.number(reading.progress.value),
                        total: format.number(reading.totalPages),
                      })
                    : reading.progress?.kind === 'page'
                      ? t('pageOnly', { page: format.number(reading.progress.value) })
                      : format.number(percent / 100, { style: 'percent' })}
                </span>
                {reading.progress ? <span>{format.number(percent / 100, { style: 'percent' })}</span> : null}
              </div>
            ) : null}
            {reading.status === 'reading' ? (
              <div className="mt-3">
                <ProgressPopover
                  readingId={reading.readingId}
                  progress={reading.progress}
                  totalPages={reading.totalPages}
                  align="start"
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {reading.startedOn || reading.finishedOn ? (
          <dl className={cn('grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm', showProgressBar && 'mt-4')}>
            {reading.startedOn ? (
              <>
                <dt className="text-muted-foreground">{t('startedOn')}</dt>
                <dd className="m-0 text-right font-medium">
                  {formatReadingDate(reading.startedOn, format, currentYear)}
                </dd>
              </>
            ) : null}
            {reading.finishedOn ? (
              <>
                <dt className="text-muted-foreground">{t('finishedOn')}</dt>
                <dd className="m-0 text-right font-medium">
                  {formatReadingDate(reading.finishedOn, format, currentYear)}
                </dd>
              </>
            ) : null}
            {durationDays !== null ? (
              <>
                <dt className="text-muted-foreground">{t('duration')}</dt>
                <dd className="m-0 text-right font-medium">
                  {pagesPerDay !== null
                    ? `${t('days', { count: durationDays })} · ${t('pagesPerDay', { count: pagesPerDay })}`
                    : t('days', { count: durationDays })}
                </dd>
              </>
            ) : null}
          </dl>
        ) : reading.isUndated ? (
          <p className={cn('text-sm text-muted-foreground', showProgressBar && 'mt-4')}>{t('undated')}</p>
        ) : null}

        <p className="mt-3.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          {reading.clubId ? (
            <>
              <Users className="size-3.5 shrink-0" aria-hidden />
              <span>{t('withClub')}</span>
            </>
          ) : (
            <span>{t('individual')}</span>
          )}
        </p>

        {rating ? <div className="mt-4 border-t border-border pt-3.5">{rating}</div> : null}

        {!isLatest ? (
          <Link
            href={bookPageHref(bookId)}
            className={cn('mt-3.5 inline-block text-sm text-primary underline underline-offset-4', FOCUS_CLASS)}
          >
            {t('backToLatest')}
          </Link>
        ) : null}
      </div>
    </section>
  );
}
