'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { MoreHorizontal } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { LibraryBookCardDTO, LibraryShelvesDTO } from '@literaclubs/library';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { FOCUS_CLASS } from '@/shared/template';
import { bookPageHref, formatReadingDate, shelfBooksHref, totalBooksCount } from '../data/library-display.util';
import { BookCover } from './book-cover.component';
import { ReadingCard } from './reading-card.component';
import { RemoveBookDialog } from './remove-book-dialog.component';
import { ShelfRow } from './shelf-row.component';

export type LibraryShelvesProps = {
  shelves: LibraryShelvesDTO;
  addBook: ReactNode;
  yearSummary?: ReactNode;
  renderMenu?: (card: LibraryBookCardDTO) => ReactNode;
};

const LINK_CLASS = `text-primary underline underline-offset-4 ${FOCUS_CLASS}`;

/**
 * `/library` shelves view (`a-prateleiras.html` and state 5 of `library/a-estados.html`):
 * Lendo agora, A ler, Lidos, and top links without out-of-MVP features.
 */
export function LibraryShelves({ shelves, addBook, yearSummary, renderMenu }: LibraryShelvesProps) {
  const t = useTranslations('library.shelves');
  const format = useFormatter();
  const totalBooks = totalBooksCount(shelves.counts);
  const menuFor = renderMenu ?? ((card: LibraryBookCardDTO) => <DefaultBookMenu card={card} />);

  return (
    <div className="mx-auto max-w-6xl px-5 pt-10 pb-16 md:pt-14 md:pb-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="overline-label text-muted-foreground">{t('overline')}</p>
          <h1 className="mt-1 text-3xl md:text-4xl">{t.rich('title', { em: (chunks) => <em>{chunks}</em> })}</h1>
        </div>
        {totalBooks > 0 ? addBook : null}
      </div>

      {totalBooks === 0 ? (
        <EmptyLibrary addBook={addBook} />
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div>
              {yearSummary ?? (
                <p className="text-sm text-muted-foreground">
                  {t('yearFinished', { count: shelves.finishedThisYear, year: String(shelves.year) })}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-4 text-sm">
              <Link href={shelfBooksHref()} className={LINK_CLASS}>
                {t('links.allBooks')}
              </Link>
              <Link href={shelfBooksHref('wishlist')} className={LINK_CLASS}>
                {t('links.wishlist', { count: format.number(shelves.counts.wishlist) })}
              </Link>
              {shelves.counts.paused > 0 ? (
                <Link href={shelfBooksHref('paused')} className={LINK_CLASS}>
                  {t('links.paused', { count: format.number(shelves.counts.paused) })}
                </Link>
              ) : null}
            </div>
          </div>

          <ReadingShelf
            cards={shelves.reading}
            count={shelves.counts.reading}
            currentYear={shelves.year}
            nextToRead={shelves.toReadSample[0]}
            menuFor={menuFor}
          />

          <ToReadShelf cards={shelves.toReadSample} count={shelves.counts.to_read} menuFor={menuFor} />

          <FinishedShelf cards={shelves.recentFinished} count={shelves.counts.finished} currentYear={shelves.year} />
        </>
      )}
    </div>
  );
}

function EmptyLibrary({ addBook }: { addBook: ReactNode }) {
  const t = useTranslations('library.shelves.empty');

  return (
    <div className="surface-paper mt-8 rounded-sm p-10 text-center">
      <h2 className="text-lg">{t('title')}</h2>
      <p className="mx-auto mt-1.5 max-w-120 text-sm text-muted-foreground">{t('description')}</p>
      {addBook ? <div className="mt-5 flex justify-center">{addBook}</div> : null}
    </div>
  );
}

function ReadingShelf({
  cards,
  count,
  currentYear,
  nextToRead,
  menuFor,
}: {
  cards: readonly LibraryBookCardDTO[];
  count: number;
  currentYear: number;
  nextToRead?: LibraryBookCardDTO;
  menuFor: (card: LibraryBookCardDTO) => ReactNode;
}) {
  const t = useTranslations('library.shelves.reading');
  const format = useFormatter();
  const headingId = useId();

  return (
    <section className="mt-10" aria-labelledby={headingId}>
      <div className="flex items-baseline justify-between gap-4 border-b border-border pb-3">
        <h2 id={headingId} className="text-2xl">
          {t('title')}
          <span className="ml-1.5 font-sans text-sm font-normal tracking-normal text-muted-foreground">
            {format.number(count)}
          </span>
        </h2>
      </div>

      {cards.length > 0 ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {cards.map((card) => (
            <ReadingCard key={card.bookId} card={card} currentYear={currentYear} menu={menuFor(card)} />
          ))}
        </div>
      ) : nextToRead ? (
        <div className="surface-paper mt-4 flex flex-wrap items-center gap-4 rounded-sm p-6 text-left">
          <p className="min-w-48 flex-1 text-sm text-muted-foreground">
            {t.rich('emptySuggestion', {
              title: nextToRead.title,
              strong: (chunks) => <strong className="font-semibold text-foreground">{chunks}</strong>,
            })}
          </p>
          <Button asChild size="sm">
            <Link href={bookPageHref(nextToRead.bookId)}>{t('emptySuggestionAction')}</Link>
          </Button>
        </div>
      ) : (
        <div className="surface-paper mt-4 rounded-sm p-6">
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        </div>
      )}
    </section>
  );
}

function ToReadShelf({
  cards,
  count,
  menuFor,
}: {
  cards: readonly LibraryBookCardDTO[];
  count: number;
  menuFor: (card: LibraryBookCardDTO) => ReactNode;
}) {
  const t = useTranslations('library.shelves.toRead');
  const headingId = useId();

  return (
    <section className="mt-10" aria-labelledby={headingId}>
      <div className="flex items-baseline justify-between gap-4 border-b border-border pb-3">
        <h2 id={headingId} className="text-2xl">
          {t('title')}
          <span className="ml-1.5 font-sans text-sm font-normal tracking-normal text-muted-foreground">
            {t('count', { count })}
          </span>
        </h2>
      </div>

      {cards.length > 0 ? (
        <>
          <div>
            {cards.map((card) => (
              <ShelfRow key={card.bookId} card={card} menu={menuFor(card)} />
            ))}
          </div>
          {count > 0 ? (
            <Link href={shelfBooksHref('to_read')} className={`mt-4 inline-flex text-sm ${LINK_CLASS}`}>
              {t('seeAll', { count })}
            </Link>
          ) : null}
        </>
      ) : (
        <div className="surface-paper mt-4 rounded-sm p-6">
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        </div>
      )}
    </section>
  );
}

function FinishedShelf({
  cards,
  count,
  currentYear,
}: {
  cards: readonly LibraryBookCardDTO[];
  count: number;
  currentYear: number;
}) {
  const t = useTranslations('library.shelves.finished');
  const format = useFormatter();
  const headingId = useId();

  return (
    <section className="mt-10" aria-labelledby={headingId}>
      <div className="flex items-baseline justify-between gap-4 border-b border-border pb-3">
        <h2 id={headingId} className="text-2xl">
          {t('title')}
          <span className="ml-1.5 font-sans text-sm font-normal tracking-normal text-muted-foreground">
            {format.number(count)}
          </span>
        </h2>
        {cards.length > 0 ? <span className="text-sm text-muted-foreground">{t('recentLabel')}</span> : null}
      </div>

      {cards.length > 0 ? (
        <>
          <div className="mt-4 grid grid-cols-3 gap-x-4 gap-y-5 sm:grid-cols-6">
            {cards.map((card) => (
              <Link
                key={card.bookId}
                href={bookPageHref(card.bookId)}
                className={`block transition-transform duration-150 hover:-translate-y-0.5 ${FOCUS_CLASS}`}
              >
                <BookCover title={card.title} authors={card.authors} coverUrl={card.coverUrl} size="fill" />
                <p className="mt-2 font-display text-sm leading-[1.25] font-semibold tracking-[-0.01em]">
                  {card.title}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {card.finishedOn ? formatReadingDate(card.finishedOn, format, currentYear) : t('undated')}
                </p>
              </Link>
            ))}
          </div>
          {count > 0 ? (
            <Link href={shelfBooksHref('finished')} className={`mt-4 inline-flex text-sm ${LINK_CLASS}`}>
              {t('seeAll', { count })}
            </Link>
          ) : null}
        </>
      ) : (
        <div className="surface-paper mt-4 rounded-sm p-6">
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        </div>
      )}
    </section>
  );
}

function DefaultBookMenu({ card }: { card: LibraryBookCardDTO }) {
  const t = useTranslations('library.shelves');
  const [removeOpen, setRemoveOpen] = useState(false);

  useEffect(() => () => setRemoveOpen(false), []);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('moreActions', { title: card.title })}
            className="text-muted-foreground hover:text-foreground"
          >
            <MoreHorizontal className="size-[1.125rem]" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuItem variant="destructive" onSelect={() => setRemoveOpen(true)}>
            {t('removeFromLibrary')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <RemoveBookDialog bookId={card.bookId} title={card.title} open={removeOpen} onOpenChange={setRemoveOpen} />
    </>
  );
}
