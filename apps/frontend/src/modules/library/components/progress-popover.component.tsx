'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import type { ProgressValue } from '@literaclubs/library';
import { Button } from '@/shared/components/ui/button';
import { FormErrorMessage } from '@/shared/components/ui/form-error-message';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage, getMessage } from '@/shared/i18n';
import { updateReadingProgressAction } from '../data/library.actions';
import { validateProgressInput } from '../data/reading-form.schema';

export type ProgressPopoverProps = {
  readingId: string;
  progress?: ProgressValue;
  totalPages?: number;
  trigger?: ReactNode;
  align?: 'start' | 'center' | 'end';
};

function initialValueOf(progress?: ProgressValue): string {
  return progress?.value !== undefined ? String(progress.value) : '';
}

function resolveKind(progress?: ProgressValue, totalPages?: number): ProgressValue['kind'] {
  if (progress) return progress.kind;
  return totalPages !== undefined ? 'page' : 'percent';
}

/**
 * "Atualizar página" inline popover (state 1 of `library/a-estados.html`):
 * saves on Enter or button click, validates bounds before sending, closes and refreshes on success,
 * and guards against double submits and stale responses after close or `<Activity>` hide.
 */
export function ProgressPopover({ readingId, progress, totalPages, trigger, align = 'start' }: ProgressPopoverProps) {
  const t = useTranslations('library.book.progress');
  const format = useFormatter();
  const router = useRouter();
  const inputId = useId();
  const errorId = useId();

  const kind = resolveKind(progress, totalPages);
  const progressKey = `${progress?.kind ?? ''}:${progress?.value ?? ''}`;
  const [trackedProgressKey, setTrackedProgressKey] = useState(progressKey);
  const [open, setOpen] = useState(false);
  const [rawValue, setRawValue] = useState(() => initialValueOf(progress));
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const requestSeqRef = useRef(0);

  if (trackedProgressKey !== progressKey) {
    setTrackedProgressKey(progressKey);
    if (!open) {
      setRawValue(initialValueOf(progress));
      setError(null);
    }
  }

  const reset = () => {
    requestSeqRef.current += 1;
    submittingRef.current = false;
    setIsSubmitting(false);
    setRawValue(initialValueOf(progress));
    setError(null);
  };

  // Next keeps pages mounted inside a hidden <Activity>; close and ignore stale responses on hide.
  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      submittingRef.current = false;
      setIsSubmitting(false);
      setError(null);
      setOpen(false);
    },
    [],
  );

  const handleOpenChange = (next: boolean) => {
    if (!next && isSubmitting) return;
    setOpen(next);
    if (next) {
      setRawValue(initialValueOf(progress));
      setError(null);
    } else {
      reset();
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;

    const validated = validateProgressInput({ kind, rawValue, totalPages });
    if (!validated.ok) {
      setError(getMessage(validated.code));
      return;
    }
    if (!validated.progress) return;

    const seq = ++requestSeqRef.current;
    submittingRef.current = true;
    setIsSubmitting(true);
    setError(null);

    const result = await Promise.resolve(updateReadingProgressAction(readingId, validated.progress)).catch(() => null);
    if (seq !== requestSeqRef.current) return;

    submittingRef.current = false;
    setIsSubmitting(false);

    if (result === null || !result.ok) {
      setError(getErrorMessage(result === null ? { errors: [DEFAULT_API_ERROR] } : { errors: result.errors }));
      return;
    }

    setOpen(false);
    reset();
    router.refresh();
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        {trigger ?? (
          <Button type="button" variant="outline" size="sm">
            {t('trigger')}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent align={align} className="w-auto max-w-[calc(100vw-2.5rem)] p-3">
        <form onSubmit={handleSubmit} noValidate>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1.5">
              <Label htmlFor={inputId} className="overline-label block leading-[1.2] text-muted-foreground">
                {kind === 'page' ? t('pageLabel') : t('percentLabel')}
              </Label>
              <Input
                id={inputId}
                inputMode="numeric"
                autoComplete="off"
                className="h-9 w-24"
                value={rawValue}
                disabled={isSubmitting}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? errorId : undefined}
                onChange={(event) => {
                  setRawValue(event.target.value);
                  if (error) setError(null);
                }}
              />
            </div>

            {kind === 'page' && totalPages !== undefined ? (
              <span className="pb-2 text-sm text-muted-foreground">
                {t('ofTotal', { total: format.number(totalPages) })}
              </span>
            ) : kind === 'percent' ? (
              <span className="pb-2 text-sm text-muted-foreground">{t('percentSymbol')}</span>
            ) : null}

            <Button type="submit" size="sm" disabled={isSubmitting}>
              {isSubmitting ? t('saving') : t('save')}
            </Button>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="px-1"
              disabled={isSubmitting}
              onClick={() => handleOpenChange(false)}
            >
              {t('cancel')}
            </Button>
          </div>
          {error ? (
            <FormErrorMessage className="mt-2">
              <span id={errorId}>{error}</span>
            </FormErrorMessage>
          ) : null}
        </form>
      </PopoverContent>
    </Popover>
  );
}
