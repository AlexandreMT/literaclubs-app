'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { LibraryErrors } from '@literaclubs/library';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/components/ui/dialog';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { Notice } from '@/shared/components/ui/notice.component';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage, getMessage } from '@/shared/i18n';
import { startReadingAction } from '../data/library.actions';
import { localTodayBrDate, parseReadingDateInput } from '../data/reading-date.util';
import { showUndoToast } from './undo-toast';

export type RereadDialogProps = {
  bookId: string;
  title: string;
  nextReadingNumber: number;
  preferredEditionId?: string;
  clubField?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
};

/**
 * "Ler de novo" dialog (state 6 of `reading/a-estados.html`):
 * pre-fills today's local date, renders the Fraunces ordinal heading and optional `clubField` slot,
 * starts a new reading via `startReadingAction`, and emits an undoable toast.
 */
export function RereadDialog({
  bookId,
  title,
  nextReadingNumber,
  preferredEditionId,
  clubField,
  open: controlledOpen,
  onOpenChange,
  trigger,
}: RereadDialogProps) {
  const t = useTranslations('library.book.reread');
  const tBook = useTranslations('library.book');
  const tShelves = useTranslations('library.shelves.names');
  const tToast = useTranslations('library.toast');
  const router = useRouter();
  const startedOnId = useId();

  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const [prevOpen, setPrevOpen] = useState(open);
  const [startedOnRaw, setStartedOnRaw] = useState(() => localTodayBrDate());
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
      setStartedOnRaw(localTodayBrDate());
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
    setStartedOnRaw(localTodayBrDate());
    setDateError(null);
    setErrors([]);
  };

  // Next keeps pages mounted inside a hidden <Activity>; reset and close when leaving the page.
  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      submittingRef.current = false;
      setIsSubmitting(false);
      setStartedOnRaw(localTodayBrDate());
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
      setStartedOnRaw(localTodayBrDate());
      setDateError(null);
      setErrors([]);
    } else {
      reset();
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;

    const parsed = parseReadingDateInput(startedOnRaw, new Date(), {
      requiredCode: LibraryErrors.READING_START_REQUIRED,
    });
    if (!parsed.ok) {
      setDateError(getMessage(parsed.code));
      return;
    }
    if (!parsed.value) return;

    const seq = ++requestSeqRef.current;
    submittingRef.current = true;
    setIsSubmitting(true);
    setDateError(null);
    setErrors([]);

    const result = await Promise.resolve(
      startReadingAction(bookId, {
        startedOn: parsed.value,
        ...(preferredEditionId ? { editionId: preferredEditionId } : {}),
      }),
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

  const readingName = tBook('readingName', { number: nextReadingNumber });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent className="max-w-[26rem]">
        <p className="overline-label text-muted-foreground">{t('overline')}</p>
        <DialogTitle className="mt-1 text-xl">
          {t.rich('title', {
            number: nextReadingNumber,
            title,
            em: (chunks) => <em>{chunks}</em>,
          })}
        </DialogTitle>
        <DialogDescription className="sr-only">{t('description', { readingName, title })}</DialogDescription>

        <form onSubmit={handleSubmit} noValidate className="mt-4 grid gap-3">
          <FormField id={startedOnId} labelVariant="overline" label={t('startedOn')} error={dateError ?? undefined}>
            {(control) => (
              <Input
                {...control}
                autoComplete="off"
                placeholder={t('startedOnPlaceholder')}
                value={startedOnRaw}
                disabled={isSubmitting}
                onChange={(event) => {
                  setStartedOnRaw(event.target.value);
                  if (dateError) setDateError(null);
                  if (errors.length > 0) setErrors([]);
                }}
              />
            )}
          </FormField>

          {clubField ?? null}

          <p className="text-xs text-muted-foreground">{t('hint')}</p>

          {errors.length > 0 ? (
            <Notice tone="error">
              <p>{getErrorMessage({ errors })}</p>
            </Notice>
          ) : null}

          <div className="mt-2 flex flex-wrap justify-end gap-2">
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
