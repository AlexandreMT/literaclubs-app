'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/components/ui/dialog';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { Notice } from '@/shared/components/ui/notice.component';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage, getMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { recordPastReadingAction } from '../data/library.actions';
import { validatePastReadingDates } from '../data/reading-form.schema';

export type PastReadingDialogProps = {
  bookId: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
};

/**
 * "Registrar uma leitura antiga" dialog (state 7 of `reading/a-estados.html`):
 * accepts full days, month+year (`mm/yyyy` / `YYYY-MM`), or undated via checkbox,
 * validates dates and ordering before sending, and resets on close or `<Activity>` hide.
 */
export function PastReadingDialog({ bookId, open: controlledOpen, onOpenChange, trigger }: PastReadingDialogProps) {
  const t = useTranslations('library.book.past');
  const router = useRouter();
  const startedOnId = useId();
  const finishedOnId = useId();
  const undatedId = useId();

  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const [prevOpen, setPrevOpen] = useState(open);
  const [startedOnRaw, setStartedOnRaw] = useState('');
  const [finishedOnRaw, setFinishedOnRaw] = useState('');
  const [undated, setUndated] = useState(false);
  const [startedOnError, setStartedOnError] = useState<string | null>(null);
  const [finishedOnError, setFinishedOnError] = useState<string | null>(null);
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
      setStartedOnRaw('');
      setFinishedOnRaw('');
      setUndated(false);
      setStartedOnError(null);
      setFinishedOnError(null);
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
    setStartedOnRaw('');
    setFinishedOnRaw('');
    setUndated(false);
    setStartedOnError(null);
    setFinishedOnError(null);
    setErrors([]);
  };

  // Next keeps pages mounted inside a hidden <Activity>; reset and close when leaving the page.
  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      submittingRef.current = false;
      setIsSubmitting(false);
      setStartedOnRaw('');
      setFinishedOnRaw('');
      setUndated(false);
      setStartedOnError(null);
      setFinishedOnError(null);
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
    if (!next) {
      reset();
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;

    const validated = validatePastReadingDates({
      startedOnRaw,
      finishedOnRaw,
      undated,
    });
    if (!validated.ok) {
      if (validated.field === 'startedOn') {
        setStartedOnError(getMessage(validated.code));
        setFinishedOnError(null);
      } else {
        setStartedOnError(null);
        setFinishedOnError(getMessage(validated.code));
      }
      return;
    }

    const seq = ++requestSeqRef.current;
    submittingRef.current = true;
    setIsSubmitting(true);
    setStartedOnError(null);
    setFinishedOnError(null);
    setErrors([]);

    const payload = {
      ...(validated.startedOn !== undefined ? { startedOn: validated.startedOn } : {}),
      ...(validated.finishedOn !== undefined ? { finishedOn: validated.finishedOn } : {}),
    };
    const result = await Promise.resolve(recordPastReadingAction(bookId, payload)).catch(() => null);

    if (seq !== requestSeqRef.current) return;

    submittingRef.current = false;
    setIsSubmitting(false);

    if (result === null || !result.ok) {
      setErrors(result === null ? [DEFAULT_API_ERROR] : result.errors);
      return;
    }

    toast(t('recorded'));
    setOpen(false);
    reset();
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent className="max-w-md">
        <DialogTitle className="text-xl">{t('title')}</DialogTitle>
        <DialogDescription className="sr-only">{t('description')}</DialogDescription>

        <form onSubmit={handleSubmit} noValidate className="mt-4 grid gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField
              id={startedOnId}
              labelVariant="overline"
              label={t('startedOn')}
              error={startedOnError ?? undefined}
            >
              {(control) => (
                <Input
                  {...control}
                  autoComplete="off"
                  placeholder={t('datePlaceholder')}
                  value={startedOnRaw}
                  disabled={isSubmitting || undated}
                  onChange={(event) => {
                    setStartedOnRaw(event.target.value);
                    if (startedOnError) setStartedOnError(null);
                    if (errors.length > 0) setErrors([]);
                  }}
                />
              )}
            </FormField>
            <FormField
              id={finishedOnId}
              labelVariant="overline"
              label={t('finishedOn')}
              error={finishedOnError ?? undefined}
            >
              {(control) => (
                <Input
                  {...control}
                  autoComplete="off"
                  placeholder={t('datePlaceholder')}
                  value={finishedOnRaw}
                  disabled={isSubmitting || undated}
                  onChange={(event) => {
                    setFinishedOnRaw(event.target.value);
                    if (finishedOnError) setFinishedOnError(null);
                    if (errors.length > 0) setErrors([]);
                  }}
                />
              )}
            </FormField>
          </div>

          <p className="text-xs text-muted-foreground">{t('dateHint')}</p>

          <label
            htmlFor={undatedId}
            className={cn(
              'inline-flex items-center gap-2 text-sm',
              isSubmitting ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
            )}
          >
            <input
              id={undatedId}
              type="checkbox"
              className={cn('size-4 rounded-sm accent-primary', FOCUS_CLASS)}
              checked={undated}
              disabled={isSubmitting}
              onChange={(event) => {
                const next = event.target.checked;
                setUndated(next);
                if (next) {
                  setStartedOnError(null);
                  setFinishedOnError(null);
                }
              }}
            />
            <span>{t('undated')}</span>
          </label>

          {errors.length > 0 ? (
            <Notice tone="error">
              <p>{getErrorMessage({ errors })}</p>
            </Notice>
          ) : null}

          <div className="mt-1 flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
              disabled={isSubmitting}
            >
              {t('cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={isSubmitting}>
              {isSubmitting ? t('submitting') : t('submit')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
