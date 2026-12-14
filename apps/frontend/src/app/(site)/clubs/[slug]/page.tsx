import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ClubPage } from '@/modules/club';
import { fetchClubBySlug } from '@/modules/club/data/club-api.client';

// Read per request with the person's token when there is one (their own draft opens too): never cached.
export const instant = false;

type ClubRouteProps = { params: Promise<{ slug: string }> };

/** Thrown when the API does not answer the club; `app/error.tsx` shows the load error with retry. */
class ClubUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The club could not be read (status ${status})`);
    this.name = 'ClubUnavailableError';
  }
}

const loadClub = cache((slug: string) => fetchClubBySlug(slug));

export async function generateMetadata({ params }: ClubRouteProps): Promise<Metadata> {
  const [{ slug }, t] = await Promise.all([params, getTranslations('club.page.metadata')]);
  const result = await loadClub(slug);
  return { title: result.ok ? result.data.name : t('title') };
}

/**
 * `/clubs/<slug>`: open without an account (the proxy lets one segment through). A published club shows its public
 * data; a draft answers only to its creator, and 404 to everyone else.
 */
export default async function ClubRoute({ params }: ClubRouteProps) {
  const { slug } = await params;
  const result = await loadClub(slug);
  if (!result.ok) {
    if (result.status === 404 || result.status === 400) notFound();
    throw new ClubUnavailableError(result.status);
  }
  return <ClubPage club={result.data} />;
}
