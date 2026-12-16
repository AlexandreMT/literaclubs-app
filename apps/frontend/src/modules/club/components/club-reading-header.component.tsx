import type { ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ClubReadingState, ClubReadingViewDTO } from '@literaclubs/club';
import { BookCover } from '@/shared/components/ui/book-cover.component';
import { stageMarkOf } from '../data/club-reading-display.util';
import { useReadingDates } from '../hooks/use-reading-dates';
import { ClubReadingStageStrip } from './club-reading-stage-strip.component';

export type ClubReadingHeaderProps = {
  reading: ClubReadingViewDTO;
  /** The manager's row under the byline ("Trocar livro", "Concluir leitura", "Remover leitura"). */
  actions?: ReactNode;
};

/** Cover, title, authors and pages, the stage strip and "Etapa 2 de 4 · 22 de novembro a 17 de janeiro". */
export function ClubReadingHeader({ reading, actions }: ClubReadingHeaderProps) {
  const t = useTranslations('club.reading.page');
  const format = useFormatter();
  const dates = useReadingDates();
  const { book } = reading;
  const state: `${ClubReadingState}` = reading.state;
  const marks = reading.stages.map((stage) => stageMarkOf(stage.status));
  const total = reading.stages.length;
  const range = dates.range(reading.startsOn, reading.endsOn);
  const strong = (chunks: ReactNode) => <strong className="font-normal text-foreground">{chunks}</strong>;
  const byline = [
    book.authors.length > 0 ? format.list(book.authors) : null,
    book.totalPages !== null ? t('pages', { count: book.totalPages }) : null,
  ].filter((part): part is string => part !== null);

  return (
    <div className="mt-5 flex items-start gap-5">
      <BookCover
        title={book.title}
        authors={book.authors}
        coverUrl={book.coverUrl ?? undefined}
        size="lg"
        className="max-sm:h-[6.5rem] max-sm:w-[4.5rem]"
      />
      <div className="min-w-0 flex-1">
        <p className="overline-label text-muted-foreground">
          {t('overline', {
            state,
            startsOn: dates.day(reading.startsOn),
            concludedOn:
              reading.concludedAt === null ? '' : format.dateTime(new Date(reading.concludedAt), { month: 'long' }),
          })}
        </p>
        <h1 className="mt-1 text-3xl md:text-4xl">{book.title}</h1>
        {byline.length > 0 ? <p className="mt-1 text-muted-foreground">{byline.join(' · ')}</p> : null}
        {actions}
        <div className="mt-4 max-w-[26rem]">
          <ClubReadingStageStrip
            marks={marks}
            label={t('strip', {
              total,
              discussed: marks.filter((mark) => mark === 'done').length,
              hasCurrent: reading.currentStagePosition === null ? 'no' : 'yes',
              current: reading.currentStagePosition ?? 0,
            })}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {reading.currentStagePosition === null
              ? t.rich('stageCount', { total, range, strong })
              : t.rich('progress', { position: reading.currentStagePosition, total, range, strong })}
          </p>
        </div>
      </div>
    </div>
  );
}
