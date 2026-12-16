import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ClubReadingPage } from '@/modules/club';
import { fetchClubReading } from '@/modules/club/data/club-reading-api.client';
import { getSessionUser } from '@/shared/session/session';
import { ChangeBookDialog } from '../_compose/change-book-dialog.component';
import { ReadingShelfCard } from '../_compose/reading-shelf-card.component';

// Read per request with the person's token when there is one (members see the materials): never cached.
export const instant = false;

type ReadingRouteProps = { params: Promise<{ slug: string; readingSlug: string }> };

/** Thrown when the API does not answer the reading; `app/error.tsx` shows the load error with retry. */
class ClubReadingUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The club reading could not be read (status ${status})`);
    this.name = 'ClubReadingUnavailableError';
  }
}

const loadReading = cache((slug: string, readingSlug: string) => fetchClubReading(slug, readingSlug));

export async function generateMetadata({ params }: ReadingRouteProps): Promise<Metadata> {
  const [{ slug, readingSlug }, t] = await Promise.all([params, getTranslations('club.reading.page.metadata')]);
  const result = await loadReading(slug, readingSlug);
  return { title: result.ok ? result.data.book.title : t('title') };
}

/**
 * `/clubs/<slug>/readings/<readingSlug>`: open without an account on a public club (the proxy lets it through);
 * members see the materials, and a signed-in person gets the "Na sua estante" card.
 */
export default async function ReadingRoute({ params }: ReadingRouteProps) {
  const { slug, readingSlug } = await params;
  const [result, user] = await Promise.all([loadReading(slug, readingSlug), getSessionUser()]);
  if (!result.ok) {
    if (result.status === 404 || result.status === 400) notFound();
    throw new ClubReadingUnavailableError(result.status);
  }
  const reading = result.data;
  return (
    <ClubReadingPage
      reading={reading}
      shelf={user === null ? null : <ReadingShelfCard workId={reading.book.workId} />}
      editing={
        reading.canManage
          ? {
              changeBook: reading.canChangeBook ? (
                <ChangeBookDialog
                  clubSlug={reading.clubSlug}
                  readingSlug={reading.slug}
                  readingUpdatedAt={reading.updatedAt}
                />
              ) : null,
            }
          : null
      }
    />
  );
}
