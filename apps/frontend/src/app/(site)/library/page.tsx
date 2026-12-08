import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { ReadingGoalSummary } from '@/modules/gamification';
import { fetchGoalProgress } from '@/modules/gamification/data/goals-api.client';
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
  // Reading the clock for the goal year requires request time under Cache Components.
  await connection();
  const currentUtcYear = new Date().getUTCFullYear();
  const [shelvesResult, goalResult] = await Promise.all([fetchShelves(), fetchGoalProgress(currentUtcYear)]);
  if (!shelvesResult.ok) throw new LibraryUnavailableError(shelvesResult.status);

  const yearSummary = goalResult.ok ? <ReadingGoalSummary progress={goalResult.data} variant="shelves" /> : undefined;

  return <LibraryShelves shelves={shelvesResult.data} addBook={<AddBookDialog />} yearSummary={yearSummary} />;
}
