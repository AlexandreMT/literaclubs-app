import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DisplayedShelf } from '@literaclubs/library';
import { ReadingGoalSummary } from '@/modules/gamification';
import { fetchGoalProgress } from '@/modules/gamification/data/goals-api.client';
import { LibraryBooks } from '@/modules/library';
import { fetchBooks } from '@/modules/library/data/library-api.client';
import { AddBookDialog } from '../_compose/add-book-dialog.component';

// Personal library data, read per request and never cached: navigations here are not instant.
export const instant = false;

const DISPLAYED_SHELVES: readonly string[] = Object.values(DisplayedShelf);
const MIN_YEAR = 1000;
const MAX_YEAR = 9999;

type LibraryBooksSearchParams = {
  shelf?: string | string[];
  year?: string | string[];
  view?: string | string[];
  page?: string | string[];
};

type LibraryBooksRouteProps = {
  searchParams: Promise<LibraryBooksSearchParams>;
};

/** Thrown when the API does not answer the books list; `app/error.tsx` shows the load error with retry. */
class LibraryBooksUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The library books could not be read (status ${status})`);
    this.name = 'LibraryBooksUnavailableError';
  }
}

function singleParam(raw: string | string[] | undefined): string | undefined {
  return typeof raw === 'string' ? raw : undefined;
}

function parseShelf(raw: string | string[] | undefined): DisplayedShelf | undefined {
  const value = singleParam(raw)?.trim();
  if (!value || !DISPLAYED_SHELVES.includes(value)) return undefined;
  return value as DisplayedShelf;
}

function parseYear(raw: string | string[] | undefined): number | undefined {
  const value = singleParam(raw)?.trim();
  if (!value || !/^\d{4}$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= MIN_YEAR && parsed <= MAX_YEAR ? parsed : undefined;
}

function parsePage(raw: string | string[] | undefined): number {
  const value = singleParam(raw)?.trim();
  if (!value || !/^\d+$/.test(value)) return 1;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
}

function parseView(raw: string | string[] | undefined): 'grid' | 'list' {
  return singleParam(raw) === 'list' ? 'list' : 'grid';
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('library.books.metadata');
  return { title: t('title') };
}

/** `/library/books`: signed-in only; all books in grid/list with shelf chips and yearly history. */
export default async function LibraryBooksRoute({ searchParams }: LibraryBooksRouteProps) {
  const params = await searchParams;
  const year = parseYear(params.year);
  const shelf = year === undefined ? parseShelf(params.shelf) : undefined;
  const page = parsePage(params.page);
  const view = parseView(params.view);

  const [result, goalResult] = await Promise.all([
    fetchBooks({ shelf, year, page }),
    year !== undefined ? fetchGoalProgress(year) : Promise.resolve(null),
  ]);
  if (!result.ok) throw new LibraryBooksUnavailableError(result.status);

  const yearSummary =
    goalResult !== null && goalResult.ok ? (
      <ReadingGoalSummary progress={goalResult.data} variant="books" />
    ) : undefined;

  return (
    <LibraryBooks
      books={result.data}
      view={view}
      shelf={shelf}
      year={year}
      addBook={<AddBookDialog />}
      yearSummary={yearSummary}
    />
  );
}
