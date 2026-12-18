import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ClubViewDTO, CurrentClubReadingsDTO } from '@literaclubs/club';
import { EmbeddedVideoPlayer } from '@/shared/components/ui/embedded-video-player.component';
import { Notice } from '@/shared/components/ui/notice.component';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { clubWizardStepRoute, CLUB_WIZARD_STEPS, stepIndexOf } from '../data/club-wizard-route.util';
import { ClubCurrentReadings } from './club-current-readings.component';
import { ClubDetailRow } from './club-detail-row.component';
import { ClubSearchCard } from './club-search-card.component';

export type ClubPageProps = {
  club: ClubViewDTO;
  /** The live readings for "Lendo agora"; `null` when the list could not be read (the section stays out). */
  currentReadings: CurrentClubReadingsDTO | null;
};

/**
 * The minimal club page (`/clubs/<slug>`): the search card enlarged, "Lendo agora", then every genre, format and
 * city, cadence, join policy and rules. No member list. A draft (only its creator receives one) carries the
 * "Rascunho" badge and a link back to the wizard.
 */
export function ClubPage({ club, currentReadings }: ClubPageProps) {
  const t = useTranslations('club');
  const dash = t('review.empty');
  const isDraft = club.status === 'draft';
  const genres = club.genres.map((genre) => genre.name).join(', ');

  return (
    <div className="mx-auto max-w-3xl px-5 pt-8 pb-16 md:pt-12 md:pb-20">
      {isDraft ? (
        <Notice tone="wait" className="mb-4">
          <p>
            <span className="mr-2 rounded-sm bg-secondary px-2 py-1 text-xs font-medium text-secondary-foreground">
              {t('page.draft')}
            </span>
            {t('page.draftNotice')}
          </p>
          <p>
            <Link
              href={clubWizardStepRoute(CLUB_WIZARD_STEPS[stepIndexOf(club.furthestStep)] ?? 'identity')}
              className={cn('rounded-sm text-primary underline underline-offset-4', FOCUS_CLASS)}
            >
              {t('page.continueEditing')}
            </Link>
          </p>
        </Notice>
      ) : null}

      <ClubSearchCard club={club} size="page" />

      {club.introVideo !== null ? (
        <section className="surface-paper mt-4 rounded-sm px-5 py-5 md:px-8">
          <h2 className="mb-4 text-lg">{t('page.introVideo')}</h2>
          <EmbeddedVideoPlayer video={club.introVideo} title={club.name} />
        </section>
      ) : null}

      {currentReadings !== null && club.slug !== null ? (
        <ClubCurrentReadings clubSlug={club.slug} data={currentReadings} />
      ) : null}

      <section className="surface-paper mt-4 rounded-sm px-5 md:px-8">
        <h2 className="pt-5 text-lg">{t('page.about')}</h2>
        <ClubDetailRow label={t('page.genres')}>{genres || dash}</ClubDetailRow>
        <ClubDetailRow label={t('page.formatAndCity')}>
          {club.format === null
            ? dash
            : t('card.formatAndCity', {
                format: t(`options.format.${club.format}.label` as 'options.format.online.label'),
                hasCity: club.city ? 'yes' : 'no',
                city: club.city ?? '',
              })}
        </ClubDetailRow>
        <ClubDetailRow label={t('page.cadence')}>
          {club.meetingCadence === null
            ? dash
            : t(`options.meetingCadence.${club.meetingCadence}` as 'options.meetingCadence.weekly')}
        </ClubDetailRow>
        <ClubDetailRow label={t('page.joinPolicy')}>
          {club.joinPolicy === null
            ? dash
            : t(`options.joinPolicy.${club.joinPolicy}.label` as 'options.joinPolicy.open.label')}
        </ClubDetailRow>
        <ClubDetailRow label={t('page.rules')} className="whitespace-pre-line">
          {club.rules ?? dash}
        </ClubDetailRow>
      </section>
    </div>
  );
}
