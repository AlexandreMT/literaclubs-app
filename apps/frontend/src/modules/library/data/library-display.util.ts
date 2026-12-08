import type { DisplayedShelf, LibraryBookCardDTO, ProgressValue } from '@literaclubs/library';
import type { useFormatter } from 'next-intl';

export type LibraryFormatter = ReturnType<typeof useFormatter>;

export function bookPageHref(bookId: string): string {
  return `/library/books/${encodeURIComponent(bookId)}`;
}

export function bookReadingHref(bookId: string, readingNumber?: number): string {
  const base = bookPageHref(bookId);
  return readingNumber !== undefined ? `${base}?reading=${readingNumber}` : base;
}

export function shelfBooksHref(shelf?: `${DisplayedShelf}`): string {
  return shelf ? `/library/books?shelf=${encodeURIComponent(shelf)}` : '/library/books';
}

export function libraryBooksHref(
  params: {
    shelf?: `${DisplayedShelf}`;
    year?: number;
    view?: 'grid' | 'list';
    page?: number;
  } = {},
): string {
  const query = new URLSearchParams();
  if (params.year !== undefined) {
    query.set('year', String(params.year));
  } else if (params.shelf !== undefined) {
    query.set('shelf', params.shelf);
  }
  if (params.view === 'list') {
    query.set('view', 'list');
  }
  if (params.page !== undefined && params.page > 1) {
    query.set('page', String(params.page));
  }
  const suffix = query.toString();
  return suffix ? `/library/books?${suffix}` : '/library/books';
}

export function totalBooksCount(counts: Record<DisplayedShelf, number>): number {
  return counts.reading + counts.paused + counts.to_read + counts.wishlist + counts.finished + counts.abandoned;
}

/** Resolves the open reading id for `BookMenu` on open shelves (`reading` / `paused`), preferring `card.openReadingId`. */
export function openReadingIdOf(card: LibraryBookCardDTO, yearView = false): string | undefined {
  if (card.displayedShelf !== 'reading' && card.displayedShelf !== 'paused') {
    return undefined;
  }
  return card.openReadingId ?? (!yearView ? card.reading?.readingId : undefined);
}

export function progressPercentOf(progress?: ProgressValue, totalPages?: number): number {
  if (!progress) return 0;
  if (progress.kind === 'percent') {
    return Math.min(100, Math.max(0, Math.round(progress.value)));
  }
  if (!totalPages || totalPages <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((progress.value / totalPages) * 100)));
}

/** Formats a `YYYY-MM-DD` or `YYYY-MM` reading date in UTC so calendar dates never shift across time zones. */
export function formatReadingDate(value: string, format: LibraryFormatter, currentYear: number): string {
  const [yearPart, monthPart, dayPart] = value.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return value;
  }

  const sameYear = year === currentYear;
  if (dayPart !== undefined) {
    const day = Number(dayPart);
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      return value;
    }
    const date = new Date(Date.UTC(year, month - 1, day, 12));
    return format.dateTime(
      date,
      sameYear
        ? { day: 'numeric', month: 'long', timeZone: 'UTC' }
        : { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' },
    );
  }

  const date = new Date(Date.UTC(year, month - 1, 1, 12));
  return format.dateTime(
    date,
    sameYear ? { month: 'long', timeZone: 'UTC' } : { month: 'long', year: 'numeric', timeZone: 'UTC' },
  );
}
