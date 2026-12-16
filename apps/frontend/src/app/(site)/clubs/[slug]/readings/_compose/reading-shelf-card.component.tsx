import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import type { ShelfStatusDTO } from '@literaclubs/library';
import { bookPageHref } from '@/modules/library';
import { fetchShelfStatus } from '@/modules/library/data/library-api.client';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { AddToShelfButton } from './add-to-shelf-button.component';

export type ReadingShelfCardProps = { workId: string };

/**
 * "Na sua estante" on a club reading page (signed in only): the book's status and percent with "Atualizar
 * página", or "Adicionar à estante" when it is not in the library; nothing when the library does not answer.
 */
export async function ReadingShelfCard({ workId }: ReadingShelfCardProps) {
  const result = await fetchShelfStatus(workId);
  if (!result.ok) return null;
  return <ShelfCardBody workId={workId} status={result.data} />;
}

function ShelfCardBody({ workId, status }: { workId: string; status: ShelfStatusDTO | null }) {
  const t = useTranslations('club.reading.page.shelf');
  const shelfNames = useTranslations('library.book.status');
  const format = useFormatter();

  return (
    <section className="surface-paper rounded-sm p-5">
      <p className="overline-label text-muted-foreground">{t('overline')}</p>
      {status === null ? (
        <AddToShelfButton workId={workId} />
      ) : (
        <>
          <p className="mt-2 text-sm">
            {status.reading?.progressPercent != null
              ? t('statusWithPercent', {
                  status: shelfNames(status.displayedShelf),
                  percent: format.number(status.reading.progressPercent),
                })
              : shelfNames(status.displayedShelf)}
            {status.reading !== null ? (
              <small className="block text-xs text-muted-foreground">
                {t('updated', {
                  date: format.dateTime(new Date(status.reading.updatedAt), { day: 'numeric', month: 'long' }),
                })}
              </small>
            ) : null}
          </p>
          <Link
            href={bookPageHref(status.bookId)}
            className={cn(
              'mt-2 inline-block rounded-sm text-sm text-primary underline underline-offset-4',
              FOCUS_CLASS,
            )}
          >
            {t('update')}
          </Link>
        </>
      )}
    </section>
  );
}
