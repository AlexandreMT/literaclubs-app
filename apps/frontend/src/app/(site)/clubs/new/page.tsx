import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { TimeZone } from '@literaclubs/shared';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import {
  CLUB_DEFAULT_COUNTRY,
  CLUB_DEFAULT_LANGUAGE,
  ClubDraftResume,
  ClubPublished,
  ClubWizard,
  clampStep,
} from '@/modules/club';
import { fetchClubBySlug, fetchCurrentDraft } from '@/modules/club/data/club-api.client';
import { TIME_ZONE_COOKIE } from '@/shared/api/api.constant';

// The person's own draft, read per request and never cached: navigations here are not instant.
export const instant = false;

type NewClubSearchParams = { step?: string | string[]; from?: string | string[]; slug?: string | string[] };

type NewClubRouteProps = { searchParams: Promise<NewClubSearchParams> };

/** Thrown when the API does not answer the open draft; `app/error.tsx` shows the load error with retry. */
class ClubDraftUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The club draft could not be read (status ${status})`);
    this.name = 'ClubDraftUnavailableError';
  }
}

/** Thrown when the API does not answer the club just published; `app/error.tsx` shows it with retry. */
class PublishedClubUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The published club could not be read (status ${status})`);
    this.name = 'PublishedClubUnavailableError';
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('club.wizard.metadata');
  return { title: t('title') };
}

/**
 * `/clubs/new`: signed-in only (the proxy sends visitors to /sign-in). With a draft open and no `?step=`, it offers
 * to resume or discard it; otherwise it shows the wizard at `?step=`, never past the furthest step the draft reached
 * (and step 1 when there is no draft). `?step=done&slug=` confirms a publication: it reads the club by slug, so a
 * reload still works once the draft is gone.
 */
export default async function NewClubRoute({ searchParams }: NewClubRouteProps) {
  const params = await searchParams;
  if (singleParam(params.step) === 'done') return publishedScreen(singleParam(params.slug));

  const [draftResult, browserZone] = await Promise.all([fetchCurrentDraft(), browserTimeZone()]);
  if (!draftResult.ok) throw new ClubDraftUnavailableError(draftResult.status);
  const draft = draftResult.data;
  const requested = singleParam(params.step);

  if (draft !== null && requested === undefined) {
    return (
      <div className="mx-auto max-w-6xl px-5">
        <ClubDraftResume draft={draft} />
      </div>
    );
  }

  return (
    <ClubWizard
      draft={draft}
      step={clampStep(requested, draft)}
      fromReview={draft !== null && singleParam(params.from) === 'review'}
      defaults={{
        timeZone: browserZone ?? DISPLAY_TIME_ZONE,
        timeZoneDetected: browserZone !== null,
        primaryLanguage: CLUB_DEFAULT_LANGUAGE,
        countryCode: CLUB_DEFAULT_COUNTRY,
      }}
    />
  );
}

async function publishedScreen(slug: string | undefined) {
  if (slug === undefined || slug === '') notFound();
  const result = await fetchClubBySlug(slug);
  if (!result.ok) {
    if (result.status === 404 || result.status === 400) notFound();
    throw new PublishedClubUnavailableError(result.status);
  }
  // Only a published club is "aberto": the creator's own draft (readable by slug) is not confirmed here.
  if (result.data.status !== 'published') notFound();
  return <ClubPublished name={result.data.name} slug={result.data.slug ?? slug} />;
}

function singleParam(raw: string | string[] | undefined): string | undefined {
  return typeof raw === 'string' ? raw : undefined;
}

/** The zone the browser reported in the `lc_tz` cookie, when it is a valid IANA zone; `null` otherwise. */
async function browserTimeZone(): Promise<string | null> {
  const raw = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  if (!raw) return null;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw).trim();
  } catch {
    decoded = raw.trim();
  }
  const parsed = TimeZone.tryCreate(decoded);
  return parsed.isOk ? parsed.instance.value : null;
}
