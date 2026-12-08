'use client';

import { useId, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/shared/components/ui/button';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { getMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { parseFinishedDateInput } from '../data/reading-date.util';

export type ReadDateFormValues = {
  finishedOn?: string;
  readMoreThanOnce: boolean;
};

export type ReadDateFormProps = {
  title: string;
  onSubmit: (values: ReadDateFormValues) => void | Promise<void>;
  onBack: () => void;
  submitting?: boolean;
  className?: string;
};

/** Optional finish date and re-read checkbox for "Já li…" (state 3 of `reading/estados-gerais.html`). */
export function ReadDateForm({ title, onSubmit, onBack, submitting = false, className }: ReadDateFormProps) {
  const t = useTranslations('library.add.readDate');
  const finishedOnId = useId();
  const reReadId = useId();
  const [finishedOnRaw, setFinishedOnRaw] = useState('');
  const [readMoreThanOnce, setReadMoreThanOnce] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const parsed = parseFinishedDateInput(finishedOnRaw);
    if (!parsed.ok) {
      setDateError(getMessage(parsed.code));
      return;
    }

    setDateError(null);
    void onSubmit({
      ...(parsed.value !== undefined ? { finishedOn: parsed.value } : {}),
      readMoreThanOnce,
    });
  };

  return (
    <div className={cn('surface-paper mt-3 rounded-sm p-4', className)}>
      <p className="overline-label text-muted-foreground">{t('heading', { title })}</p>
      <form onSubmit={handleSubmit} noValidate className="mt-3 grid gap-3">
        <FormField
          id={finishedOnId}
          labelVariant="overline"
          label={t('finishedOn')}
          hint={t('finishedOnHint')}
          error={dateError ?? undefined}
        >
          {(control) => (
            <Input
              {...control}
              autoComplete="off"
              placeholder={t('finishedOnPlaceholder')}
              value={finishedOnRaw}
              disabled={submitting}
              onChange={(event) => {
                setFinishedOnRaw(event.target.value);
                if (dateError) setDateError(null);
              }}
            />
          )}
        </FormField>

        <label
          htmlFor={reReadId}
          className={cn(
            'inline-flex items-center gap-2 text-sm',
            submitting ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
          )}
        >
          <input
            id={reReadId}
            type="checkbox"
            className={cn('size-4 rounded-sm accent-primary', FOCUS_CLASS)}
            checked={readMoreThanOnce}
            disabled={submitting}
            onChange={(event) => setReadMoreThanOnce(event.target.checked)}
          />
          <span>{t('readMoreThanOnce')}</span>
        </label>

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onBack} disabled={submitting}>
            {t('back')}
          </Button>
          <Button type="submit" size="sm" disabled={submitting}>
            {submitting ? t('submitting') : t('submit')}
          </Button>
        </div>
      </form>
    </div>
  );
}
