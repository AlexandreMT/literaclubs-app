import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LibraryShelves } from '@/modules/library';
import { fetchShelves } from '@/modules/library/data/library-api.client';
import { AddBookDialog } from './_compose/add-book-dialog.component';

// Personal library data, read per request and never cached: navigations here are not instant.
export const instant = false;

/** Thrown when the API does not answer the shelves; `app/error.tsx` shows the load error with retry. */
class LibraryUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The library shelves could not be read (status ${status})`);
    this.name = 'LibraryUnavailableError';
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('library.shelves.metadata');
  return { title: t('title') };
}

/** `/library`: signed-in only (the proxy sends visitors to /sign-in); the three reading shelves. */
export default async function LibraryRoute() {
  const result = await fetchShelves();
  if (!result.ok) throw new LibraryUnavailableError(result.status);

  return <LibraryShelves shelves={result.data} addBook={<AddBookDialog />} />;
}
