'use client';

import { useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import type { ClubStep, ClubViewDTO } from '@literaclubs/club';
import { Button } from '@/shared/components/ui/button';
import { EmbeddedVideoPlayer } from '@/shared/components/ui/embedded-video-player.component';
import { Notice } from '@/shared/components/ui/notice.component';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { HOME_ROUTE } from '@/shared/routes.constant';
import { FOCUS_CLASS, QUIET_LINK_CLASS } from '@/shared/template';
import { publishDraftAction, saveDraftStepAction } from '../data/club.actions';
import { countryNameOf, languageNameOf, timeZoneLabelParts } from '../data/club-option.util';
import { clubPublishedRoute, clubWizardStepRoute, stepOfRequiredField } from '../data/club-wizard-route.util';
import { ClubDetailRow } from './club-detail-row.component';
import { ClubSearchCard } from './club-search-card.component';
import { ClubWizardFrame } from './club-wizard-frame.component';

export type ClubReviewStepProps = {
  draft: ClubViewDTO;
};

const INCOMPLETE = 'CLUB_INCOMPLETE';

type MissingField = { field: string; step: `${ClubStep}` };
type Failure = { kind: 'incomplete'; fields: MissingField[] } | { kind: 'error'; errors: string[] };

/**
 * The last step (`a-etapas.html`, "5 · Revisar e publicar"): the club as it shows in search, the summary of each
 * section with "Editar" (back here after saving), "Guardar rascunho" and "Publicar clube". An incomplete draft lists
 * the missing fields, each linked to the step that fills it.
 */
export function ClubReviewStep({ draft }: ClubReviewStepProps) {
  const t = useTranslations('club');
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState<'publish' | 'save' | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const busyRef = useRef(false);

  const run = async (kind: 'publish' | 'save') => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(kind);
    setFailure(null);
    const outcome = await (kind === 'publish' ? publishOnce() : saveOnce()).catch((): Failure => ({
      kind: 'error',
      errors: [DEFAULT_API_ERROR],
    }));
    // A publish that went through stays busy while the done screen loads: the draft is gone, nothing is left to send.
    if (outcome === null && kind === 'publish') return;
    busyRef.current = false;
    setBusy(null);
    if (outcome !== null) setFailure(outcome);
  };

  const publishOnce = async (): Promise<Failure | null> => {
    const published = await publishDraftAction(draft.id);
    if (published.ok) {
      router.replace(clubPublishedRoute(published.data.slug));
      return null;
    }
    if (published.errors.includes(INCOMPLETE))
      return { kind: 'incomplete', fields: missingFieldsOf(published.details) };
    return { kind: 'error', errors: published.errors };
  };

  const saveOnce = async (): Promise<Failure | null> => {
    const saved = await saveDraftStepAction(draft.id, 'review', { advance: false });
    if (saved.ok) {
      router.push(HOME_ROUTE);
      return null;
    }
    return { kind: 'error', errors: saved.errors };
  };

  const dash = t('review.empty');
  const genres = draft.genres.map((genre) => genre.name).join(', ');
  const timeZone = draft.timeZone === null ? '' : timeZoneLabelParts(draft.timeZone, locale, new Date()).name;
  const rulesCount = (draft.rules ?? '').split('\n').filter((line) => line.trim() !== '').length;

  const save = () => void run('save');
  const saveDraftClass = cn(QUIET_LINK_CLASS, 'rounded-sm text-sm disabled:cursor-not-allowed disabled:opacity-60');

  return (
    <ClubWizardFrame
      current="review"
      furthestStep={draft.furthestStep}
      barAction={
        <button type="button" onClick={save} disabled={busy !== null} className={saveDraftClass}>
          {t('wizard.later')}
        </button>
      }
    >
      <h1 className="mt-4 text-3xl min-[900px]:mt-0">
        {t.rich('review.heading', { name: draft.name, em: (chunks) => <em>{chunks}</em> })}
      </h1>
      <p className="mt-2 text-muted-foreground">{t('review.lead')}</p>

      <div className="mt-6">
        <ClubSearchCard club={draft} size="card" />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{t('review.cardCaption')}</p>

      {draft.introVideo !== null ? (
        <ReviewSection step="identity" title={t('review.introVideo')}>
          <div className="py-4">
            <EmbeddedVideoPlayer video={draft.introVideo} title={draft.name} />
          </div>
        </ReviewSection>
      ) : null}

      <ReviewSection step="audience" title={t('steps.audience.title')}>
        <ClubDetailRow label={t('review.genres')}>{genres || dash}</ClubDetailRow>
        <ClubDetailRow label={t('review.languageAndPlace')}>
          {draft.primaryLanguage === null || draft.countryCode === null
            ? dash
            : t('review.languageAndPlaceValue', {
                language: languageNameOf(draft.primaryLanguage, locale),
                hasCity: draft.city ? 'yes' : 'no',
                city: draft.city ?? '',
                country: countryNameOf(draft.countryCode, locale),
              })}
        </ClubDetailRow>
        <ClubDetailRow label={t('review.audience')}>
          {t('review.audienceValue', {
            hasAudience: draft.audience ? 'yes' : 'no',
            audience: draft.audience ?? '',
            ageRange: t(`options.ageRange.${draft.ageRange}` as 'options.ageRange.all'),
          })}
        </ClubDetailRow>
      </ReviewSection>

      <ReviewSection step="meetings" title={t('steps.meetings.title')}>
        <ClubDetailRow label={t('review.formatAndCadence')}>
          {t('review.formatAndCadenceValue', {
            format: draft.format ?? 'none',
            cadence: draft.meetingCadence ?? 'none',
            hasTimeZone: timeZone ? 'yes' : 'no',
            timeZone,
          })}
        </ClubDetailRow>
      </ReviewSection>

      <ReviewSection step="access" title={t('steps.access.title')}>
        <ClubDetailRow label={t('review.access')}>
          {t('review.accessValue', {
            visibility: draft.visibility ?? 'none',
            joinPolicy: draft.joinPolicy ?? 'none',
            hasLimit: draft.memberLimit === null ? 'no' : 'yes',
            limit: draft.memberLimit ?? 0,
          })}
        </ClubDetailRow>
        <ClubDetailRow label={t('review.rules')}>
          {rulesCount === 0 ? dash : t('review.rulesCount', { count: rulesCount })}
        </ClubDetailRow>
      </ReviewSection>

      {failure?.kind === 'incomplete' ? (
        <Notice tone="error" className="mt-6">
          <p>{t('review.incomplete')}</p>
          <ul className="mt-1 grid gap-0.5">
            {failure.fields.map(({ field, step }) => (
              <li key={field}>
                <Link
                  href={clubWizardStepRoute(step, { fromReview: true })}
                  className={cn('rounded-sm text-primary underline underline-offset-4', FOCUS_CLASS)}
                >
                  {t(`fields.${field}.label` as 'fields.name.label')}
                </Link>
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <div className="mt-8">
        <div className="flex items-center justify-between gap-4">
          <button type="button" onClick={save} disabled={busy !== null} className={saveDraftClass}>
            {busy === 'save' ? t('review.saving') : t('review.saveDraft')}
          </button>
          <Button type="button" size="tall" onClick={() => void run('publish')} disabled={busy !== null}>
            {busy === 'publish' ? t('review.publishing') : t('review.publish')}
          </Button>
        </div>
        {failure?.kind === 'error' ? (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {getErrorMessage({ errors: failure.errors })}
          </p>
        ) : null}
      </div>
    </ClubWizardFrame>
  );
}

function ReviewSection({ step, title, children }: { step: `${ClubStep}`; title: string; children: ReactNode }) {
  const t = useTranslations('club.review');
  return (
    <section className="surface-paper mt-3 rounded-sm px-5 first-of-type:mt-6">
      <h2 className="flex items-baseline justify-between pt-5 text-lg">
        {title}
        <Link
          href={clubWizardStepRoute(step, { fromReview: true })}
          aria-label={t('editSection', { section: title })}
          className={cn(
            'rounded-sm font-sans text-sm font-normal tracking-normal text-primary underline underline-offset-4',
            FOCUS_CLASS,
          )}
        >
          {t('edit')}
        </Link>
      </h2>
      {children}
    </section>
  );
}

/** The fields named by `CLUB_INCOMPLETE` in `details[0].fields`, each with its step; unknown names are left out. */
function missingFieldsOf(details: unknown[]): MissingField[] {
  const first = details[0];
  if (typeof first !== 'object' || first === null || !('fields' in first) || !Array.isArray(first.fields)) return [];
  return first.fields.flatMap((field: unknown) => {
    const step = typeof field === 'string' ? stepOfRequiredField(field) : null;
    return typeof field === 'string' && step !== null ? [{ field, step }] : [];
  });
}
