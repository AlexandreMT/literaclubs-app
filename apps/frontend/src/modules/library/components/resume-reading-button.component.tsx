'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { getErrorMessage } from '@/shared/i18n';
import { changeStatusAction } from '../data/library.actions';
import { showUndoToast } from './undo-toast';

export type ResumeReadingButtonProps = {
  readingId: string;
  title: string;
};

/**
 * "Retomar" action button for paused books (state 10 of `reading/estados-gerais.html`):
 * moves the paused reading back to `reading`, guards against double-clicks and `<Activity>`
 * hide/show staleness, and shows an undoable toast.
 */
export function ResumeReadingButton({ readingId, title }: ResumeReadingButtonProps) {
  const t = useTranslations('library.books.row');
  const tShelves = useTranslations('library.shelves.names');
  const tToast = useTranslations('library.toast');
  const router = useRouter();

  const [isPending, setIsPending] = useState(false);
  const pendingRef = useRef(false);
  const requestSeqRef = useRef(0);

  // Next keeps pages mounted inside a hidden <Activity>; reset pending state and ignore stale responses.
  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      pendingRef.current = false;
      setIsPending(false);
    },
    [],
  );

  const handleClick = async () => {
    if (pendingRef.current) return;
    const seq = ++requestSeqRef.current;
    pendingRef.current = true;
    setIsPending(true);

    const result = await Promise.resolve(changeStatusAction(readingId, { status: 'reading' })).catch(() => null);
    if (seq !== requestSeqRef.current) return;

    pendingRef.current = false;
    setIsPending(false);

    if (result === null || !result.ok) {
      toast.error(getErrorMessage(result === null ? null : { errors: result.errors }));
      return;
    }

    showUndoToast({
      message: tToast('moved', { title, shelf: tShelves(result.data.displayedShelf) }),
      undoLabel: tToast('undo'),
      bookId: result.data.bookId,
      undo: result.data.undo,
      onUndone: () => router.refresh(),
    });
    router.refresh();
  };

  return (
    <Button type="button" variant="outline" size="sm" disabled={isPending} onClick={() => void handleClick()}>
      {t('resume')}
    </Button>
  );
}
