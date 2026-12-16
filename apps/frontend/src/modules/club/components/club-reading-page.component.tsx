import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronLeft, PencilLine } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ClubReadingState, ClubReadingViewDTO } from '@literaclubs/club';
import { cn } from '@/shared/lib/class-name.util';
import { clubRoute } from '@/shared/routes.constant';
import { Notice } from '@/shared/components/ui/notice.component';
import { FOCUS_CLASS } from '@/shared/template';
import { ClubReadingAddStage } from './club-reading-add-stage.component';
import { ClubReadingHeader } from './club-reading-header.component';
import { ClubReadingManageActions } from './club-reading-manage-actions.component';
import { ClubReadingSidebar } from './club-reading-sidebar.component';
import { ClubReadingStageSection } from './club-reading-stage-section.component';

/** What a manager's page adds to the read-only one, composed in the app layer. */
export type ClubReadingEditingSlots = { changeBook: ReactNode | null };

export type ClubReadingPageProps = {
  reading: ClubReadingViewDTO;
  /** The "Na sua estante" card, composed in the app layer; `null` without a session. */
  shelf: ReactNode | null;
  /** Absent or `null`: the page is read-only. A concluded reading, or a viewer who cannot manage, also reads only. */
  editing?: ClubReadingEditingSlots | null;
};

/**
 * `/clubs/<slug>/readings/<readingSlug>` (`b-membro.html`): the header, then the stages as a table of contents,
 * with the side column (after the header on a phone, on the right from 900px). A manager gets the page of
 * `b-criador.html`: "Editar" on each stage, "Adicionar etapa" at the end, and the reading's actions in the header.
 */
export function ClubReadingPage({ reading, shelf, editing }: ClubReadingPageProps) {
  const t = useTranslations('club.reading.page');
  const tEdit = useTranslations('club.reading.edit');
  const state: `${ClubReadingState}` = reading.state;
  const manages = editing !== undefined && editing !== null && reading.canManage && state !== 'concluded';
  const manage = manages
    ? {
        totalPages: reading.book.totalPages,
        timeZone: reading.timeZone,
        readingStartsOn: reading.startsOn,
        removable: reading.stages.length > 1,
      }
    : null;

  return (
    <div className="mx-auto max-w-6xl px-5 pt-6 pb-16 md:pb-20">
      <Link
        href={clubRoute(reading.clubSlug)}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-sm text-sm text-primary underline underline-offset-4',
          FOCUS_CLASS,
        )}
      >
        <ChevronLeft className="size-4 shrink-0" aria-hidden />
        {t('back')}
      </Link>

      {manages ? (
        <Notice icon={PencilLine} className="mt-5">
          <p>{tEdit('notice')}</p>
        </Notice>
      ) : null}

      <ClubReadingHeader
        reading={reading}
        actions={manages ? <ClubReadingManageActions reading={reading} changeBook={editing.changeBook} /> : null}
      />

      <div className="mt-8 grid items-start gap-4 min-[900px]:grid-cols-[minmax(0,1fr)_20rem] min-[900px]:gap-6">
        <ClubReadingSidebar reading={reading} shelf={shelf} />
        <div className="min-w-0 min-[900px]:order-1">
          {reading.wholeReadingMaterials === null ? (
            <p className="mb-3 text-sm text-muted-foreground">{t('membersOnly')}</p>
          ) : null}
          <ol aria-label={t('stages')} className="grid gap-3">
            {reading.stages.map((stage) => (
              <ClubReadingStageSection
                key={stage.id}
                clubSlug={reading.clubSlug}
                readingSlug={reading.slug}
                readingUpdatedAt={reading.updatedAt}
                stage={stage}
                concluded={state === 'concluded'}
                manage={manage}
              />
            ))}
            {manages ? <ClubReadingAddStage reading={reading} /> : null}
          </ol>
        </div>
      </div>
    </div>
  );
}
