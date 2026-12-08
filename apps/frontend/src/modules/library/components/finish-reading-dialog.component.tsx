'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/components/ui/dialog';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { Notice } from '@/shared/components/ui/notice.component';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage, getMessage } from '@/shared/i18n';
import { changeStatusAction, markReadAction } from '../data/library.actions';
import { localTodayBrDate, parseFinishedDateInput } from '../data/reading-date.util';
import { showUndoToast } from './undo-toast';

export type FinishReadingDialogProps = {
  bookId: string;
  title: string;
  openReadingId?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
};

/**
 * "Terminei" dialog (state 2 of `library/a-estados.html`, without resenha or troca):
 * pre-fills today's local date, calls `changeStatusAction` when an open reading exists
 * or `markReadAction` from a shelf (allowing blank date), and emits an undoable toast.
 */
export function FinishReadingDialog({
  bookId,
  title,
  openReadingId,
  open: controlledOpen,
  onOpenChange,
  trigger,
}: FinishReadingDialogProps) {
  const t = useTranslations('library.finish');
  const tShelves = useTranslations('library.shelves.names');
  const tToast = useTranslations('library.toast');
  const router = useRouter();
  const finishedOnId = useId();

  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const [prevOpen, setPrevOpen] = useState(open);
  const [finishedOnRaw, setFinishedOnRaw] = useState(() => localTodayBrDate());
  const [dateError, setDateError] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const requestSeqRef = useRef(0);
  const openRef = useRef(open);
  const onOpenChangeRef = useRef(onOpenChange);

  useEffect(() => {
    openRef.current = open;
    onOpenChangeRef.current = onOpenChange;
  });

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setFinishedOnRaw(localTodayBrDate());
      setDateError(null);
      setErrors([]);
    }
  }

  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };

  const reset = () => {
    requestSeqRef.current += 1;
    submittingRef.current = false;
    setIsSubmitting(false);
    setFinishedOnRaw(localTodayBrDate());
    setDateError(null);
    setErrors([]);
  };

  // Next keeps pages mounted inside a hidden <Activity>; reset and close when leaving the page.
  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      submittingRef.current = false;
      setIsSubmitting(false);
      setFinishedOnRaw(localTodayBrDate());
      setDateError(null);
      setErrors([]);
      setInternalOpen(false);
      if (openRef.current) {
        onOpenChangeRef.current?.(false);
      }
    },
    [],
  );

  const handleOpenChange = (next: boolean) => {
    if (isSubmitting) return;
    setOpen(next);
    if (next) {
      setFinishedOnRaw(localTodayBrDate());
      setDateError(null);
      setErrors([]);
    } else {
      reset();
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;

    const parsed = parseFinishedDateInput(finishedOnRaw, new Date(), { required: Boolean(openReadingId) });
    if (!parsed.ok) {
      setDateError(getMessage(parsed.code));
      return;
    }

    const seq = ++requestSeqRef.current;
    submittingRef.current = true;
    setIsSubmitting(true);
    setDateError(null);
    setErrors([]);

    const result = await Promise.resolve(
      openReadingId
        ? changeStatusAction(openReadingId, { status: 'finished', finishedOn: parsed.value })
        : markReadAction(bookId, parsed.value !== undefined ? { finishedOn: parsed.value } : {}),
    ).catch(() => null);

    if (seq !== requestSeqRef.current) return;

    submittingRef.current = false;
    setIsSubmitting(false);

    if (result === null || !result.ok) {
      setErrors(result === null ? [DEFAULT_API_ERROR] : result.errors);
      return;
    }

    showUndoToast({
      message: tToast('moved', { title, shelf: tShelves(result.data.displayedShelf) }),
      undoLabel: tToast('undo'),
      bookId: result.data.bookId,
      undo: result.data.undo,
      onUndone: () => router.refresh(),
    });
    setOpen(false);
    reset();
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent className="max-w-md">
        <p className="overline-label text-muted-foreground">{t('overline')}</p>
        <DialogTitle className="mt-1 text-xl">
          {t.rich('title', { title, em: (chunks) => <em>{chunks}</em> })}
        </DialogTitle>
        <DialogDescription className="sr-only">{t('description', { title })}</DialogDescription>

        <form onSubmit={handleSubmit} noValidate className="mt-4 grid gap-4">
          <FormField
            id={finishedOnId}
            labelVariant="overline"
            label={t('finishedOn')}
            hint={openReadingId ? t('finishedOnHintRequired') : t('finishedOnHintOptional')}
            error={dateError ?? undefined}
          >
            {(control) => (
              <Input
                {...control}
                autoComplete="off"
                placeholder={t('finishedOnPlaceholder')}
                value={finishedOnRaw}
                disabled={isSubmitting}
                onChange={(event) => {
                  setFinishedOnRaw(event.target.value);
                  if (dateError) setDateError(null);
                  if (errors.length > 0) setErrors([]);
                }}
              />
            )}
          </FormField>

          {errors.length > 0 ? (
            <Notice tone="error">
              <p>{getErrorMessage({ errors })}</p>
            </Notice>
          ) : null}

          <div className="mt-1 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={isSubmitting}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t('submitting') : t('submit')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
