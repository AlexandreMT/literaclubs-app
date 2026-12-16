import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import { fetchClubBySlug } from '@/modules/club/data/club-api.client';
import { fetchCurrentReadings } from '@/modules/club/data/club-reading-api.client';
import { cn } from '@/shared/lib/class-name.util';
import { clubRoute } from '@/shared/routes.constant';
import { FOCUS_CLASS } from '@/shared/template';
import { StartReadingForm } from '../_compose/start-reading-form.component';

// Who may start a reading is read per request with the person's token: never cached.
export const instant = false;

type NewReadingRouteProps = { params: Promise<{ slug: string }> };

/** Thrown when the API does not answer the club; `app/error.tsx` shows the load error with retry. */
class ClubUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The club could not be read (status ${status})`);
    this.name = 'ClubUnavailableError';
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('club.reading.start.metadata');
  return { title: t('title') };
}

/**
 * `/clubs/<slug>/readings/new`: signed-in only (the proxy sends visitors to /sign-in). Only who manages the club's
 * readings (`canManage` of the current list) gets the start form; everyone else gets a 404.
 */
export default async function NewReadingRoute({ params }: NewReadingRouteProps) {
  const { slug } = await params;
  const [clubResult, readings, t] = await Promise.all([
    fetchClubBySlug(slug),
    fetchCurrentReadings(slug),
    getTranslations('club.reading.start'),
  ]);
  if (!clubResult.ok) {
    if (clubResult.status === 404 || clubResult.status === 400) notFound();
    throw new ClubUnavailableError(clubResult.status);
  }
  if (!readings.ok || !readings.data.canManage) notFound();
  const club = clubResult.data;

  return (
    <div className="mx-auto max-w-[44rem] px-5 pt-6 pb-16 md:pb-20">
      <Link
        href={clubRoute(slug)}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-sm text-sm text-primary underline underline-offset-4',
          FOCUS_CLASS,
        )}
      >
        <ChevronLeft className="size-4 shrink-0" aria-hidden />
        {t('back')}
      </Link>
      <h1 className="mt-5 text-3xl">{t('title')}</h1>
      <StartReadingForm
        clubSlug={slug}
        timeZone={club.timeZone ?? DISPLAY_TIME_ZONE}
        meetingCadence={club.meetingCadence}
      />
    </div>
  );
}
