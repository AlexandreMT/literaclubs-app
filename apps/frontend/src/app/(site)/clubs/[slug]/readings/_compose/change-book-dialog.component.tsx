'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { clubReadingErrorMessage, formatDocumentSize, useReadingDates } from '@/modules/club';
import { changeBookAction } from '@/modules/club/data/club-reading.actions';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/components/ui/dialog';
import { Notice } from '@/shared/components/ui/notice.component';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import type { ClubPickedBook } from './club-book-search.actions';
import { ClubBookSearch } from './club-book-search.component';

/** `readingUpdatedAt` is the reading's version as the page loaded it; the change sends it back. */
export type ChangeBookDialogProps = { clubSlug: string; readingSlug: string; readingUpdatedAt: string };

/**
 * "Trocar livro" in the manager's row of a scheduled reading: the catalog search in a dialog. Picking a book changes
 * it at once; a refusal (a book shorter than the stages, a reading already started) shows in the dialog.
 */
export function ChangeBookDialog({ clubSlug, readingSlug, readingUpdatedAt }: ChangeBookDialogProps) {
  const t = useTranslations('club.reading.start.changeBook');
  const locale = useLocale();
  const router = useRouter();
  const dates = useReadingDates();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setPending(false);
    setError(null);
  };

  // The page may stay mounted and hidden: leaving it closes and clears the dialog.
  useEffect(
    () => () => {
      setOpen(false);
      setPending(false);
      setError(null);
    },
    [],
  );

  const change = async (book: ClubPickedBook) => {
    setPending(true);
    setError(null);
    const result = await changeBookAction(clubSlug, readingSlug, {
      workId: book.workId,
      editionId: book.editionId,
      expectedUpdatedAt: readingUpdatedAt,
    }).catch(() => null);
    if (result?.ok) {
      setOpen(false);
      reset();
      router.refresh();
      return;
    }
    setPending(false);
    setError(
      clubReadingErrorMessage(result ?? { errors: [DEFAULT_API_ERROR], details: [] }, {
        date: dates.day,
        size: (bytes) => formatDocumentSize(bytes, locale),
      }),
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className={cn(
            'cursor-pointer rounded-sm text-sm text-muted-foreground underline underline-offset-4 transition-[opacity,background-color,color] duration-150 hover:text-foreground',
            FOCUS_CLASS,
          )}
        >
          {t('trigger')}
        </button>
      </DialogTrigger>
      <DialogContent placement="top" className="max-w-[34rem] p-5">
        <DialogTitle className="text-xl">{t('title')}</DialogTitle>
        <DialogDescription className="mt-2 mb-4">{t('description')}</DialogDescription>
        {error !== null ? (
          <Notice tone="error" className="mb-4">
            <p role="alert">{error}</p>
          </Notice>
        ) : null}
        {pending ? (
          <p role="status" className="mb-4 text-sm text-muted-foreground">
            {t('pending')}
          </p>
        ) : null}
        <ClubBookSearch onPick={change} />
      </DialogContent>
    </Dialog>
  );
}
