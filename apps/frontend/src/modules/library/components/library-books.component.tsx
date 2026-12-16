'use client';

import { useId, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, LayoutGrid, List } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { DisplayedShelf, LibraryBookCardDTO, LibraryBooksDTO } from '@literaclubs/library';
import { fieldClassName } from '@/shared/components/ui/input';
import { PaginationControls } from '@/shared/components/ui/pagination-controls';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS, QUIET_LINK_CLASS } from '@/shared/template';
import {
  bookReadingHref,
  formatReadingDate,
  libraryBooksHref,
  openReadingIdOf,
  type LibraryFormatter,
} from '../data/library-display.util';
import { BookCover } from '@/shared/components/ui/book-cover.component';
import { activeProgressLabel, BookListRow, pausedStoppedLabel } from './book-list-row.component';
import { BookMenu } from './book-menu.component';
import { ResumeReadingButton } from './resume-reading-button.component';
import { ShelfChips } from './shelf-chips.component';

export type LibraryBooksProps = {
  books: LibraryBooksDTO;
  view: 'grid' | 'list';
  shelf?: `${DisplayedShelf}`;
  year?: number;
  addBook: ReactNode;
  yearSummary?: ReactNode;
};

type MonthGroup = {
  key: string;
  year?: number;
  month?: number;
  items: LibraryBookCardDTO[];
};

function cardReactKey(card: LibraryBookCardDTO): string {
  return card.reading ? `${card.bookId}:${card.reading.readingId}` : card.bookId;
}

function yearOptionsFor(years: readonly number[], activeYear?: number): number[] {
  if (activeYear === undefined || years.includes(activeYear)) {
    return [...years];
  }
  return [...years, activeYear].sort((a, b) => b - a);
}

function groupItemsByMonth(items: readonly LibraryBookCardDTO[]): MonthGroup[] {
  const groups = new Map<string, MonthGroup>();

  for (const item of items) {
    const match = item.finishedOn?.match(/^(\d{4})-(\d{2})(?:-\d{2})?$/);
    const parsedYear = match ? Number(match[1]) : Number.NaN;
    const parsedMonth = match ? Number(match[2]) : Number.NaN;
    const valid =
      Number.isInteger(parsedYear) && Number.isInteger(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12;
    const key = valid && match ? `${match[1]}-${match[2]}` : 'undated';

    let group = groups.get(key);
    if (!group) {
      group = valid ? { key, year: parsedYear, month: parsedMonth, items: [] } : { key: 'undated', items: [] };
      groups.set(key, group);
    }
    group.items.push(item);
  }

  const ordered = Array.from(groups.values()).sort((a, b) => {
    if (a.key === 'undated') return 1;
    if (b.key === 'undated') return -1;
    return b.key.localeCompare(a.key);
  });

  for (const group of ordered) {
    group.items.sort((a, b) => (b.finishedOn ?? '').localeCompare(a.finishedOn ?? ''));
  }

  return ordered;
}

/**
 * `/library/books` ("Todos os livros", `reading/todos-os-livros.html` and states 9–11 of
 * `reading/estados-gerais.html`): grid/list views, shelf chips, yearly month groups, and URL-backed filters.
 */
export function LibraryBooks({ books, view, shelf, year, addBook, yearSummary }: LibraryBooksProps) {
  const t = useTranslations('library.books');
  const router = useRouter();
  const yearSelectId = useId();

  const currentYear = year ?? new Date().getUTCFullYear();
  const years = yearOptionsFor(books.years, year);
  const totalPages = Math.ceil(books.total / books.pageSize);
  const isYearView = year !== undefined;

  const handleYearChange = (rawValue: string) => {
    if (rawValue === '') {
      router.push(libraryBooksHref({ view }));
      return;
    }
    const nextYear = Number(rawValue);
    if (Number.isInteger(nextYear)) {
      router.push(libraryBooksHref({ year: nextYear, view }));
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-5 pt-6 pb-16 md:pt-8 md:pb-20">
      <Link href="/library" className={cn('inline-flex items-center gap-1.5 text-sm', QUIET_LINK_CLASS)}>
        <ArrowLeft className="size-4 shrink-0" aria-hidden />
        {t('backToLibrary')}
      </Link>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="overline-label text-muted-foreground">{t('overline')}</p>
          <h1 className="mt-1 text-3xl md:text-4xl">{t.rich('title', { em: (chunks) => <em>{chunks}</em> })}</h1>
        </div>
        {addBook}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <label htmlFor={yearSelectId} className="sr-only">
            {t('toolbar.yearLabel')}
          </label>
          <select
            id={yearSelectId}
            aria-label={t('toolbar.yearLabel')}
            value={year !== undefined ? String(year) : ''}
            disabled={years.length === 0}
            onChange={(event) => handleYearChange(event.target.value)}
            className={cn(fieldClassName, 'h-9 w-auto cursor-pointer')}
          >
            <option value="">{t('toolbar.allYears')}</option>
            {years.map((itemYear) => (
              <option key={itemYear} value={String(itemYear)}>
                {t('toolbar.yearOption', { year: String(itemYear) })}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2 text-sm" role="group" aria-label={t('toolbar.viewLabel')}>
          <ViewToggleButton
            active={view === 'grid'}
            onClick={() => {
              if (view !== 'grid') {
                router.push(libraryBooksHref({ shelf, year, view: 'grid', page: books.page }));
              }
            }}
          >
            <LayoutGrid className="size-3.5 shrink-0" aria-hidden />
            {t('toolbar.grid')}
          </ViewToggleButton>
          <ViewToggleButton
            active={view === 'list'}
            onClick={() => {
              if (view !== 'list') {
                router.push(libraryBooksHref({ shelf, year, view: 'list', page: books.page }));
              }
            }}
          >
            <List className="size-3.5 shrink-0" aria-hidden />
            {t('toolbar.list')}
          </ViewToggleButton>
        </div>
      </div>

      <ShelfChips counts={books.counts} view={view} shelf={shelf} year={year} />

      {isYearView ? (
        <div className="mt-8 flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-2xl">
            {t('yearHeading', { count: books.finishedInYear ?? books.total, year: String(year) })}
          </h2>
          {yearSummary ?? null}
        </div>
      ) : null}

      {books.items.length === 0 ? (
        <EmptyBooksState
          shelf={shelf}
          year={year}
          total={books.total}
          resetHref={libraryBooksHref({ shelf, year, view })}
        />
      ) : isYearView ? (
        <YearGroupedBooks items={books.items} view={view} currentYear={currentYear} />
      ) : view === 'list' ? (
        <div className="mt-6">
          {books.items.map((card) => (
            <BookListRow key={cardReactKey(card)} card={card} currentYear={currentYear} />
          ))}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-3 gap-x-4 gap-y-5 sm:grid-cols-6">
          {books.items.map((card) => (
            <BookGridCard
              key={cardReactKey(card)}
              card={card}
              currentYear={currentYear}
              shelfFilter={shelf}
              yearView={false}
            />
          ))}
        </div>
      )}

      {books.pageSize > 0 && books.total > books.pageSize && totalPages > 1 ? (
        <div className="mt-8">
          <PaginationControls
            page={books.page}
            totalPages={totalPages}
            totalItems={books.total}
            totalLabel={t('pagination.booksLabel', { count: books.total })}
            onPageChange={(nextPage) => router.push(libraryBooksHref({ shelf, year, view, page: nextPage }))}
          />
        </div>
      ) : null}
    </div>
  );
}

function ViewToggleButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex cursor-pointer items-center gap-1.5 rounded-sm border px-3 py-1.5 transition-colors duration-150',
        FOCUS_CLASS,
        active
          ? 'border-primary bg-primary text-primary-foreground hover:opacity-90'
          : 'border-input bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}

function YearGroupedBooks({
  items,
  view,
  currentYear,
}: {
  items: readonly LibraryBookCardDTO[];
  view: 'grid' | 'list';
  currentYear: number;
}) {
  const t = useTranslations('library.books');
  const format = useFormatter();
  const baseId = useId();
  const groups = groupItemsByMonth(items);

  return (
    <div>
      {groups.map((group) => {
        const headingId = `${baseId}-${group.key}`;
        const headingLabel =
          group.year !== undefined && group.month !== undefined
            ? format.dateTime(new Date(Date.UTC(group.year, group.month - 1, 15, 12)), {
                month: 'long',
                timeZone: 'UTC',
              })
            : t('undated');

        return (
          <section key={group.key} className="mt-7" aria-labelledby={headingId}>
            <h3
              id={headingId}
              className="mb-3 border-b border-border pb-2 font-sans text-muted-foreground overline-label"
            >
              {headingLabel}
            </h3>
            {view === 'list' ? (
              <div>
                {group.items.map((card) => (
                  <BookListRow key={cardReactKey(card)} card={card} currentYear={currentYear} yearView />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-x-4 gap-y-5 sm:grid-cols-6">
                {group.items.map((card) => (
                  <BookGridCard key={cardReactKey(card)} card={card} currentYear={currentYear} yearView />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function BookGridCard({
  card,
  currentYear,
  shelfFilter,
  yearView,
}: {
  card: LibraryBookCardDTO;
  currentYear: number;
  shelfFilter?: `${DisplayedShelf}`;
  yearView: boolean;
}) {
  const tBooks = useTranslations('library.books');
  const tRow = useTranslations('library.books.row');
  const tShelves = useTranslations('library.shelves.names');
  const format = useFormatter();

  const href = bookReadingHref(card.bookId, yearView ? card.reading?.number : undefined);
  const isPaused = !yearView && card.displayedShelf === 'paused';
  const openReadingId = openReadingIdOf(card, yearView);
  const subtitle = gridSubtitle({ card, currentYear, shelfFilter, yearView, tBooks, tRow, tShelves, format });

  return (
    <article className="flex flex-col">
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden="true"
        className={cn('block transition-transform duration-150 hover:-translate-y-0.5', FOCUS_CLASS)}
      >
        <BookCover title={card.title} authors={card.authors} coverUrl={card.coverUrl} size="fill" />
      </Link>
      <div className="mt-2 flex items-start justify-between gap-1">
        <div className="min-w-0 flex-1">
          <p className="font-display text-sm leading-[1.25] font-semibold tracking-[-0.01em]">
            <Link href={href} className={cn('transition-colors duration-150 hover:text-primary', FOCUS_CLASS)}>
              {card.title}
            </Link>
          </p>
          {subtitle ? <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p> : null}
        </div>
        <div className="-mt-1 -mr-1.5 shrink-0">
          <BookMenu
            bookId={card.bookId}
            displayedShelf={card.displayedShelf}
            openReadingId={openReadingId}
            title={card.title}
          />
        </div>
      </div>
      {isPaused && openReadingId ? (
        <div className="mt-2">
          <ResumeReadingButton readingId={openReadingId} title={card.title} />
        </div>
      ) : null}
    </article>
  );
}

function gridSubtitle({
  card,
  currentYear,
  shelfFilter,
  yearView,
  tBooks,
  tRow,
  tShelves,
  format,
}: {
  card: LibraryBookCardDTO;
  currentYear: number;
  shelfFilter?: `${DisplayedShelf}`;
  yearView: boolean;
  tBooks: ReturnType<typeof useTranslations<'library.books'>>;
  tRow: ReturnType<typeof useTranslations<'library.books.row'>>;
  tShelves: ReturnType<typeof useTranslations<'library.shelves.names'>>;
  format: LibraryFormatter;
}): string | null {
  if (yearView) {
    const dateLabel = card.finishedOn ? formatReadingDate(card.finishedOn, format, currentYear) : tBooks('undated');
    return card.reading && card.reading.number > 1 ? `${dateLabel} · ${tBooks('rereadTag')}` : dateLabel;
  }

  if (card.displayedShelf === 'paused') {
    return pausedStoppedLabel(card.reading, tRow, format) ?? tShelves('paused');
  }

  if (card.displayedShelf === 'reading') {
    return activeProgressLabel(card.reading, tRow, format) ?? tShelves('reading');
  }

  if (card.displayedShelf === 'finished') {
    return card.finishedOn ? formatReadingDate(card.finishedOn, format, currentYear) : tBooks('undated');
  }

  if (shelfFilter === undefined) {
    return tShelves(card.displayedShelf);
  }

  return card.authors.length > 0 ? format.list(card.authors) : tShelves(card.displayedShelf);
}

function EmptyBooksState({
  shelf,
  year,
  total,
  resetHref,
}: {
  shelf?: `${DisplayedShelf}`;
  year?: number;
  total: number;
  resetHref: string;
}) {
  const t = useTranslations('library.books.empty');

  if (total > 0) {
    return (
      <div className="surface-paper mt-6 rounded-sm p-10 text-center">
        <p className="text-sm text-muted-foreground">{t('pageOutOfRange')}</p>
        <Link
          href={resetHref}
          className={cn('mt-3 inline-flex text-sm text-primary underline underline-offset-4', FOCUS_CLASS)}
        >
          {t('backToFirstPage')}
        </Link>
      </div>
    );
  }

  const message = year !== undefined ? t('year', { year: String(year) }) : shelf !== undefined ? t(shelf) : t('all');

  return (
    <div className="surface-paper mt-6 rounded-sm p-10 text-center">
      <p className="mx-auto max-w-120 text-sm text-muted-foreground">{message}</p>
    </div>
  );
}
