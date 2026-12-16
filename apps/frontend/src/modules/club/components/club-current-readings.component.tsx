import { useId } from 'react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import type { ClubReadingState, ClubReadingSummaryDTO, CurrentClubReadingsDTO } from '@literaclubs/club';
import { BookCover } from '@/shared/components/ui/book-cover.component';
import { buttonVariants } from '@/shared/components/ui/button';
import { clubReadingRoute, newClubReadingRoute } from '@/shared/routes.constant';
import { chaptersOf, summaryMarks } from '../data/club-reading-display.util';
import { useReadingDates } from '../hooks/use-reading-dates';
import { ClubReadingStageStrip } from './club-reading-stage-strip.component';

export type ClubCurrentReadingsProps = { clubSlug: string; data: CurrentClubReadingsDTO };

/**
 * "Lendo agora" on the club page: each live reading with its stage, next discussion and link. A manager also gets
 * "Nova leitura"; with no reading the section shows only that to a manager, and nothing to anyone else.
 */
export function ClubCurrentReadings({ clubSlug, data }: ClubCurrentReadingsProps) {
  const t = useTranslations('club.reading.current');
  const headingId = useId();
  if (!data.canManage && data.readings.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className="surface-paper mt-4 rounded-sm px-5 pb-5 md:px-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pt-5">
        <h2 id={headingId} className="text-lg">
          {t('heading')}
        </h2>
        {data.canManage ? (
          <Link href={newClubReadingRoute(clubSlug)} className={buttonVariants({ size: 'sm' })}>
            {t('newReading')}
          </Link>
        ) : null}
      </div>
      {data.readings.length > 0 ? (
        <ul className="mt-3">
          {data.readings.map((reading) => (
            <CurrentReadingItem key={reading.slug} clubSlug={clubSlug} reading={reading} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function CurrentReadingItem({ clubSlug, reading }: { clubSlug: string; reading: ClubReadingSummaryDTO }) {
  const t = useTranslations('club.reading');
  const format = useFormatter();
  const dates = useReadingDates();
  const state: `${ClubReadingState}` = reading.state;
  const { book, currentStage } = reading;
  const chapters = chaptersOf(currentStage);
  const excerpt =
    chapters === null
      ? t('current.excerptPages', { from: currentStage.pageFrom, to: currentStage.pageTo })
      : t('current.excerptChapters', chapters);
  const meta =
    state === 'scheduled'
      ? [t('current.startsOn', { date: dates.day(reading.startsOn) }), excerpt]
      : [
          t('current.stageOf', { position: currentStage.position, total: reading.stageCount }),
          excerpt,
          reading.nextDiscussionAt === null
            ? null
            : t('current.discussionOn', { date: dates.instantDay(reading.nextDiscussionAt) }),
        ];
  const marks = summaryMarks(reading);

  return (
    <li className="flex gap-3.5 border-t py-4 first:border-t-0 first:pt-0 last:pb-0">
      <BookCover title={book.title} authors={book.authors} coverUrl={book.coverUrl ?? undefined} size="sm" />
      <div className="min-w-0 flex-1">
        <h3 className="text-base leading-[1.3]">{book.title}</h3>
        {book.authors.length > 0 ? (
          <p className="mt-0.5 text-sm text-muted-foreground">{format.list(book.authors)}</p>
        ) : null}
        <p className="mt-1.5 text-xs text-muted-foreground">
          {meta.filter((part): part is string => part !== null).join(' · ')}
        </p>
        <ClubReadingStageStrip
          className="mt-3.5"
          marks={marks}
          label={t('page.strip', {
            total: reading.stageCount,
            discussed: marks.filter((mark) => mark === 'done').length,
            hasCurrent: marks.includes('now') ? 'yes' : 'no',
            current: currentStage.position,
          })}
        />
        <Link
          href={clubReadingRoute(clubSlug, reading.slug)}
          className={buttonVariants({ size: 'sm', className: 'mt-3.5' })}
        >
          {t('current.open')}
        </Link>
      </div>
    </li>
  );
}
