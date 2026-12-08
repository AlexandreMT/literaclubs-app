import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { BookPage, bookPageHref } from '@/modules/library';
import { fetchBookPage } from '@/modules/library/data/library-api.client';
import { importEditionAction, listEditionsAction } from '../../_compose/edition-picker.actions';

// Personal library book page, read per request and never cached: navigations here are not instant.
export const instant = false;

type BookRouteSearchParams = {
  reading?: string | string[];
};

type BookRouteProps = {
  params: Promise<{ bookId: string }>;
  searchParams: Promise<BookRouteSearchParams>;
};

/** Thrown when the API does not answer the book page; `app/error.tsx` shows the load error with retry. */
class BookUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The library book could not be read (status ${status})`);
    this.name = 'BookUnavailableError';
  }
}

const loadBookPage = cache((bookId: string, readingNumber?: number) => fetchBookPage(bookId, readingNumber));

type ReadingQueryParse = { kind: 'none' } | { kind: 'valid'; value: number } | { kind: 'invalid' };

function parseReadingQuery(raw: string | string[] | undefined): ReadingQueryParse {
  if (raw === undefined) return { kind: 'none' };
  if (typeof raw !== 'string') return { kind: 'invalid' };
  const trimmed = raw.trim();
  if (trimmed === '') return { kind: 'none' };
  if (!/^[1-9]\d*$/.test(trimmed)) return { kind: 'invalid' };
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? { kind: 'valid', value: parsed } : { kind: 'invalid' };
}

export async function generateMetadata({ params, searchParams }: BookRouteProps): Promise<Metadata> {
  const [{ bookId }, query, t] = await Promise.all([params, searchParams, getTranslations('library.book.metadata')]);
  const reading = parseReadingQuery(query.reading);
  const result = await loadBookPage(bookId, reading.kind === 'valid' ? reading.value : undefined);
  return { title: result.ok ? result.data.work.title : t('title') };
}

/** `/library/books/[bookId]`: signed-in only; book details, selected reading, history, and notes. */
export default async function BookRoute({ params, searchParams }: BookRouteProps) {
  const [{ bookId }, query] = await Promise.all([params, searchParams]);
  const reading = parseReadingQuery(query.reading);

  if (reading.kind === 'invalid') {
    redirect(bookPageHref(bookId));
  }

  const readingNumber = reading.kind === 'valid' ? reading.value : undefined;
  const result = await loadBookPage(bookId, readingNumber);

  if (!result.ok) {
    if (result.status === 404) notFound();
    if (result.status === 400) {
      if (result.errors.includes('READING_NUMBER_INVALID')) {
        redirect(bookPageHref(bookId));
      }
      if (result.errors.includes('INVALID_ID')) {
        notFound();
      }
    }
    throw new BookUnavailableError(result.status);
  }

  return (
    <BookPage page={result.data} editionPicker={{ load: listEditionsAction, importByIsbn: importEditionAction }} />
  );
}
