'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/components/ui/dialog';
import { Notice } from '@/shared/components/ui/notice.component';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage } from '@/shared/i18n';
import { removeBookAction } from '../data/library.actions';

export type RemoveBookDialogProps = {
  bookId: string;
  title: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  readingsCount?: number;
  quotesCount?: number;
  onRemoved?: () => void;
};

/**
 * Confirmation alertdialog for permanent book removal (state 8 of `reading/estados-gerais.html`).
 * Prevents double submits and clears errors/open state on close or when a kept-mounted page hides.
 */
export function RemoveBookDialog({
  bookId,
  title,
  open: controlledOpen,
  onOpenChange,
  trigger,
  readingsCount,
  quotesCount,
  onRemoved,
}: RemoveBookDialogProps) {
  const t = useTranslations('library.remove');
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [isRemoving, setIsRemoving] = useState(false);
  const submittingRef = useRef(false);
  const requestSeqRef = useRef(0);

  const open = controlledOpen ?? internalOpen;
  const openRef = useRef(open);
  const onOpenChangeRef = useRef(onOpenChange);

  useEffect(() => {
    openRef.current = open;
    onOpenChangeRef.current = onOpenChange;
  });

  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };

  const reset = () => {
    requestSeqRef.current += 1;
    submittingRef.current = false;
    setIsRemoving(false);
    setErrors([]);
  };

  // Next keeps pages mounted inside a hidden <Activity>; reset and close when leaving the page.
  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      submittingRef.current = false;
      setIsRemoving(false);
      setErrors([]);
      setInternalOpen(false);
      if (openRef.current) {
        onOpenChangeRef.current?.(false);
      }
    },
    [],
  );

  const handleOpenChange = (next: boolean) => {
    if (isRemoving) return;
    setOpen(next);
    reset();
  };

  const onRemove = async () => {
    if (submittingRef.current) return;
    const seq = ++requestSeqRef.current;
    submittingRef.current = true;
    setIsRemoving(true);
    setErrors([]);

    const result = await removeBookAction(bookId).catch(() => null);
    if (seq !== requestSeqRef.current) return;

    submittingRef.current = false;
    setIsRemoving(false);

    if (result === null || !result.ok) {
      setErrors(result === null ? [DEFAULT_API_ERROR] : result.errors);
      return;
    }

    toast(t('removed', { title }));
    setOpen(false);
    reset();
    if (onRemoved) {
      onRemoved();
    } else {
      router.refresh();
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent role="alertdialog" className="max-w-md">
        <DialogTitle className="text-xl">{t('title', { title })}</DialogTitle>
        <DialogDescription className="mt-2">
          <RemovalDescription readingsCount={readingsCount} quotesCount={quotesCount} />
        </DialogDescription>
        {errors.length > 0 ? (
          <Notice tone="error" className="mt-4">
            <p>{getErrorMessage({ errors })}</p>
          </Notice>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={isRemoving}>
            {t('cancel')}
          </Button>
          <Button type="button" variant="destructive" onClick={onRemove} disabled={isRemoving}>
            {isRemoving ? t('submitting') : t('submit')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RemovalDescription({ readingsCount, quotesCount }: { readingsCount?: number; quotesCount?: number }) {
  const t = useTranslations('library.remove');

  if (readingsCount === undefined && quotesCount === undefined) {
    return t('description');
  }

  const readings = readingsCount ?? 0;
  const quotes = quotesCount ?? 0;
  const shape = readings > 0 && quotes > 0 ? 'both' : readings > 0 ? 'readings' : quotes > 0 ? 'quotes' : 'none';

  return t('descriptionWithCounts', {
    shape,
    readings: t('readings', { count: readings }),
    quotes: t('quotes', { count: quotes }),
  });
}
