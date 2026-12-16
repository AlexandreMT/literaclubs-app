import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import type { ClubReadingViewDTO } from '@literaclubs/club';
import { useReadingDates } from '../hooks/use-reading-dates';
import { ClubReadingMaterialRow } from './club-reading-material-row.component';

export type ClubReadingSidebarProps = { reading: ClubReadingViewDTO; shelf: ReactNode | null };

/** "Próxima discussão", the materials of the whole reading, and the person's shelf card when signed in. */
export function ClubReadingSidebar({ reading, shelf }: ClubReadingSidebarProps) {
  const t = useTranslations('club.reading.page.sidebar');
  const dates = useReadingDates();
  const next = reading.nextDiscussionAt;
  // The next discussion is the current stage's, or stage 1's while the reading is scheduled.
  const nextPosition = reading.currentStagePosition ?? 1;
  const nextStage = next === null ? undefined : reading.stages.find((stage) => stage.position === nextPosition);
  const whole = reading.wholeReadingMaterials;

  return (
    <aside className="grid gap-4 min-[900px]:order-2">
      {next !== null ? (
        <section className="surface-paper rounded-sm p-5">
          <p className="overline-label text-muted-foreground">{t('nextDiscussion')}</p>
          <p className="mt-2 font-display text-xl font-semibold first-letter:uppercase">{dates.weekdayAtTime(next)}</p>
          {nextStage !== undefined ? (
            <p className="mt-1 text-xs text-muted-foreground">{t('upToPage', { page: nextStage.pageTo })}</p>
          ) : null}
        </section>
      ) : null}
      {whole !== null && whole.length > 0 ? (
        <section className="surface-paper rounded-sm p-5">
          <h2 className="text-lg">{t('wholeReading')}</h2>
          <ul className="mt-3">
            {whole.map((material) => (
              <ClubReadingMaterialRow
                key={material.id}
                clubSlug={reading.clubSlug}
                readingSlug={reading.slug}
                material={material}
              />
            ))}
          </ul>
        </section>
      ) : null}
      {shelf}
    </aside>
  );
}
