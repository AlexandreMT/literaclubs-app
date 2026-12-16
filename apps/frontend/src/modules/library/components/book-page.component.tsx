'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, ChevronDown, RotateCcw } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { BookPageDTO, DisplayedShelf, LibraryChangeDTO, ReadingStatus, Shelf } from '@literaclubs/library';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { getErrorMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS, QUIET_LINK_CLASS } from '@/shared/template';
import { changeStatusAction, moveToShelfAction, startReadingAction, type ActionResult } from '../data/library.actions';
import { bookPageHref } from '../data/library-display.util';
import { localTodayIsoDate } from '../data/reading-date.util';
import { BookCover } from '@/shared/components/ui/book-cover.component';
import { BookMenu } from './book-menu.component';
import { FinishReadingDialog } from './finish-reading-dialog.component';
import { QuotesBlock } from './quotes-block.component';
import { RatingField } from './rating-field.component';
import { ReadingBlock } from './reading-block.component';
import { type EditionPickerActions } from './reading-form.component';
import { ReadingNotes } from './reading-notes.component';
import { ReadingsList } from './readings-list.component';
import { RereadDialog } from './reread-dialog.component';
import { showUndoToast } from './undo-toast';

export type BookPageProps = {
  page: BookPageDTO;
  editionPicker: EditionPickerActions;
  clubField?: ReactNode;
  quotes?: ReactNode;
  rating?: ReactNode;
};

type StatusOption =
  | { key: 'current'; kind: 'current'; labelKey: 'reading' | 'paused' | 'to_read' | 'wishlist' }
  | { key: 'pause' | 'resume' | 'abandon'; kind: 'status'; status: `${ReadingStatus}` }
  | { key: 'toRead' | 'wishlist'; kind: 'shelf'; shelf: `${Shelf}` }
  | { key: 'startReading'; kind: 'start' }
  | { key: 'reread'; kind: 'reread' }
  | { key: 'finish'; kind: 'finish' };

const STATUS_OPTIONS_BY_SHELF: Record<`${DisplayedShelf}`, readonly StatusOption[]> = {
  reading: [
    { key: 'current', kind: 'current', labelKey: 'reading' },
    { key: 'pause', kind: 'status', status: 'paused' },
    { key: 'abandon', kind: 'status', status: 'abandoned' },
    { key: 'finish', kind: 'finish' },
  ],
  paused: [
    { key: 'resume', kind: 'status', status: 'reading' },
    { key: 'current', kind: 'current', labelKey: 'paused' },
    { key: 'abandon', kind: 'status', status: 'abandoned' },
    { key: 'finish', kind: 'finish' },
  ],
  to_read: [
    { key: 'startReading', kind: 'start' },
    { key: 'current', kind: 'current', labelKey: 'to_read' },
    { key: 'wishlist', kind: 'shelf', shelf: 'wishlist' },
    { key: 'finish', kind: 'finish' },
  ],
  wishlist: [
    { key: 'startReading', kind: 'start' },
    { key: 'toRead', kind: 'shelf', shelf: 'to_read' },
    { key: 'current', kind: 'current', labelKey: 'wishlist' },
    { key: 'finish', kind: 'finish' },
  ],
  finished: [
    { key: 'reread', kind: 'reread' },
    { key: 'toRead', kind: 'shelf', shelf: 'to_read' },
    { key: 'wishlist', kind: 'shelf', shelf: 'wishlist' },
  ],
  abandoned: [
    { key: 'reread', kind: 'reread' },
    { key: 'toRead', kind: 'shelf', shelf: 'to_read' },
    { key: 'wishlist', kind: 'shelf', shelf: 'wishlist' },
  ],
};

/**
 * `/library/books/[bookId]` screen (`reading/a-livro.html` + states 1, 2, 6, 7, 8, 9 of `reading/a-estados.html`):
 * displays the book hero, shelf status menu, primary shelf action, `ReadingBlock` (with `RatingField` default),
 * `ReadingsList`, `ReadingNotes`, and `QuotesBlock` default (unaffected when swapping `?reading=N`).
 */
export function BookPage({ page, editionPicker, clubField, quotes, rating }: BookPageProps) {
  const t = useTranslations('library.book');
  const tMenu = useTranslations('library.menu');
  const tShelves = useTranslations('library.shelves.names');
  const tToast = useTranslations('library.toast');
  const format = useFormatter();
  const router = useRouter();

  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [rereadOpen, setRereadOpen] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);

  const pendingRef = useRef(false);
  const requestSeqRef = useRef(0);

  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      pendingRef.current = false;
      setIsTransitioning(false);
      setStatusMenuOpen(false);
      setFinishOpen(false);
      setRereadOpen(false);
    },
    [],
  );

  const openReading = page.readings.find((item) => item.status === 'reading' || item.status === 'paused');
  const latestReading = page.readings[page.readings.length - 1];
  const defaultReadingId = openReading?.readingId ?? latestReading?.readingId;
  const isLatestSelected = page.selected ? page.selected.readingId === defaultReadingId : true;
  const nextReadingNumber = page.readings.reduce((max, item) => (item.number > max ? item.number : max), 0) + 1;
  const currentYear = new Date().getUTCFullYear();

  const pageCount = page.selected?.totalPages ?? page.work.defaultEdition?.pageCount;
  const statusLabel = t(`status.${page.displayedShelf}`);
  const overlineParts = [statusLabel];
  if (page.rereadCount > 0) {
    overlineParts.push(t('rereadCount', { count: page.rereadCount }));
  } else if (page.selected && !page.selected.clubId) {
    overlineParts.push(t('individualReading'));
  }

  const authorParts: string[] = [];
  if (page.work.authors.length > 0) {
    authorParts.push(format.list(page.work.authors));
  }
  if (pageCount !== undefined) {
    authorParts.push(t('pages', { count: pageCount }));
  }

  const runTransition = async (execute: () => Promise<ActionResult<LibraryChangeDTO>>) => {
    if (pendingRef.current) return;
    const seq = ++requestSeqRef.current;
    pendingRef.current = true;
    setIsTransitioning(true);

    const result = await Promise.resolve(execute()).catch(() => null);
    if (seq !== requestSeqRef.current) return;

    pendingRef.current = false;
    setIsTransitioning(false);

    if (result === null || !result.ok) {
      toast.error(getErrorMessage(result === null ? null : { errors: result.errors }));
      return;
    }

    showUndoToast({
      message: tToast('moved', { title: page.work.title, shelf: tShelves(result.data.displayedShelf) }),
      undoLabel: tToast('undo'),
      bookId: result.data.bookId,
      undo: result.data.undo,
      onUndone: () => router.refresh(),
    });
    router.refresh();
  };

  const handleStatusOption = (option: StatusOption) => {
    switch (option.kind) {
      case 'current':
        return;
      case 'finish':
        setFinishOpen(true);
        return;
      case 'reread':
        setRereadOpen(true);
        return;
      case 'status':
        if (!openReading) {
          toast.error(getErrorMessage({ errors: ['READING_NOT_FOUND'] }));
          return;
        }
        void runTransition(() => changeStatusAction(openReading.readingId, { status: option.status }));
        return;
      case 'start':
        void runTransition(() =>
          startReadingAction(page.bookId, {
            startedOn: localTodayIsoDate(),
            ...(page.preferredEditionId ? { editionId: page.preferredEditionId } : {}),
          }),
        );
        return;
      case 'shelf':
        void runTransition(() => moveToShelfAction(page.bookId, option.shelf));
        return;
    }
  };

  const statusOptions = STATUS_OPTIONS_BY_SHELF[page.displayedShelf];

  return (
    <div className="mx-auto max-w-6xl px-5 pt-6 pb-16 md:pt-8 md:pb-20">
      <Link href="/library" className={cn('inline-flex items-center gap-1.5 text-sm', QUIET_LINK_CLASS)}>
        <ArrowLeft className="size-4 shrink-0" aria-hidden />
        {t('backToLibrary')}
      </Link>

      <div className="mt-5 flex items-start gap-5">
        <BookCover
          title={page.work.title}
          authors={page.work.authors}
          coverUrl={page.work.defaultEdition?.coverUrl}
          size="lg"
        />
        <div className="min-w-0 flex-1">
          <p className="overline-label text-muted-foreground">{overlineParts.join(' · ')}</p>
          <h1 className="mt-1 text-3xl md:text-4xl">{page.work.title}</h1>
          {authorParts.length > 0 ? <p className="mt-1 text-muted-foreground">{authorParts.join(' · ')}</p> : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 sm:ml-[6.75rem]">
        <DropdownMenu open={statusMenuOpen} onOpenChange={setStatusMenuOpen}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              disabled={isTransitioning}
              aria-label={t('statusButtonLabel', { shelf: statusLabel })}
              className={cn(
                'inline-flex cursor-pointer items-center gap-2 rounded-sm border border-input bg-card px-3 py-2 text-sm font-medium text-foreground transition-[opacity,background-color,color] duration-150 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60',
                FOCUS_CLASS,
              )}
            >
              <span
                aria-hidden="true"
                className={cn('size-2 rounded-full', page.displayedShelf === 'reading' ? 'bg-accent' : 'bg-primary')}
              />
              <span>{statusLabel}</span>
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-48">
            <DropdownMenuLabel>{tMenu('moveToLabel')}</DropdownMenuLabel>
            {statusOptions.map((option) => {
              if (option.kind === 'current') {
                return (
                  <DropdownMenuItem key={option.key} disabled onSelect={() => undefined}>
                    <span className="flex w-full items-center justify-between gap-2">
                      <span>{t(`status.${option.labelKey}`)}</span>
                      <Check className="size-3.5 text-primary" aria-hidden />
                    </span>
                  </DropdownMenuItem>
                );
              }
              return (
                <DropdownMenuItem
                  key={option.key}
                  disabled={isTransitioning}
                  onSelect={() => handleStatusOption(option)}
                >
                  {tMenu(option.key)}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        {page.displayedShelf === 'reading' ? (
          <Button type="button" disabled={isTransitioning} onClick={() => setFinishOpen(true)}>
            {t('actions.finish')}
          </Button>
        ) : page.displayedShelf === 'paused' && openReading ? (
          <Button
            type="button"
            disabled={isTransitioning}
            onClick={() => void runTransition(() => changeStatusAction(openReading.readingId, { status: 'reading' }))}
          >
            {t('actions.resume')}
          </Button>
        ) : page.displayedShelf === 'to_read' || page.displayedShelf === 'wishlist' ? (
          <Button
            type="button"
            disabled={isTransitioning}
            onClick={() =>
              void runTransition(() =>
                startReadingAction(page.bookId, {
                  startedOn: localTodayIsoDate(),
                  ...(page.preferredEditionId ? { editionId: page.preferredEditionId } : {}),
                }),
              )
            }
          >
            {t('actions.startReading')}
          </Button>
        ) : (
          <Button type="button" variant="outline" disabled={isTransitioning} onClick={() => setRereadOpen(true)}>
            <RotateCcw className="size-4" aria-hidden />
            {t('actions.reread')}
          </Button>
        )}

        <BookMenu
          bookId={page.bookId}
          displayedShelf={page.displayedShelf}
          openReadingId={openReading?.readingId}
          title={page.work.title}
          readingsCount={page.readings.length}
          quotesCount={page.quotes.length}
          onRemoved={() => router.push('/library')}
        />
      </div>

      <FinishReadingDialog
        bookId={page.bookId}
        title={page.work.title}
        openReadingId={openReading?.readingId}
        open={finishOpen}
        onOpenChange={setFinishOpen}
      />

      <RereadDialog
        bookId={page.bookId}
        title={page.work.title}
        nextReadingNumber={nextReadingNumber}
        preferredEditionId={page.preferredEditionId}
        clubField={clubField}
        open={rereadOpen}
        onOpenChange={setRereadOpen}
      />

      <div className="mt-8 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
        <div className="grid gap-4 lg:order-2">
          {page.selected ? (
            <ReadingBlock
              bookId={page.bookId}
              workId={page.work.workId}
              reading={page.selected}
              isLatest={isLatestSelected}
              currentYear={currentYear}
              editionPicker={editionPicker}
              clubField={clubField}
              rating={
                rating !== undefined ? (
                  rating
                ) : (
                  <RatingField
                    readingId={page.selected.readingId}
                    readingNumber={page.selected.number}
                    rating={page.selected.rating}
                    ratingVisibility={page.selected.ratingVisibility}
                  />
                )
              }
              onReadingDeleted={() => {
                router.replace(bookPageHref(page.bookId));
                router.refresh();
              }}
            />
          ) : null}

          <ReadingsList
            bookId={page.bookId}
            readings={page.readings}
            selectedReadingId={page.selected?.readingId}
            currentYear={currentYear}
          />
        </div>

        <div className="grid gap-4 lg:order-1">
          {page.selected ? (
            <ReadingNotes
              readingId={page.selected.readingId}
              readingNumber={page.selected.number}
              notes={page.selected.notes}
            />
          ) : null}
          {quotes !== undefined ? (
            quotes
          ) : (
            <QuotesBlock
              bookId={page.bookId}
              quotes={page.quotes}
              readings={page.readings}
              selectedReading={page.selected}
            />
          )}
        </div>
      </div>
    </div>
  );
}
