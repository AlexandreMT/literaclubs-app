'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Lock } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { NOTES_MAX_LENGTH, ReadingNotes as ReadingNotesVO } from '@literaclubs/library';
import { Button } from '@/shared/components/ui/button';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Notice } from '@/shared/components/ui/notice.component';
import { Textarea } from '@/shared/components/ui/textarea';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage, getMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { updateReadingNotesAction } from '../data/library.actions';

export type ReadingNotesProps = {
  readingId: string;
  readingNumber: number;
  notes?: string;
};

/**
 * Reading personal notes card (`Observações da Nª leitura`, `a-livro.html` + state 8 of `a-estados.html`):
 * always stays mounted even when empty, edits inline with `section-open`, validates length with `ReadingNotesVO`,
 * and resets when switching reading or hiding under `<Activity>`.
 */
export function ReadingNotes({ readingId, readingNumber, notes }: ReadingNotesProps) {
  const t = useTranslations('library.book.notes');
  const tBook = useTranslations('library.book');
  const format = useFormatter();
  const router = useRouter();
  const headingId = useId();
  const textareaId = useId();

  const [sourceKey, setSourceKey] = useState(() => `${readingId}:${notes ?? ''}`);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(notes ?? '');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const savingRef = useRef(false);
  const requestSeqRef = useRef(0);
  const notesRef = useRef(notes ?? '');

  useEffect(() => {
    notesRef.current = notes ?? '';
  });

  const currentSourceKey = `${readingId}:${notes ?? ''}`;
  if (sourceKey !== currentSourceKey) {
    setSourceKey(currentSourceKey);
    setIsEditing(false);
    setDraft(notes ?? '');
    setFieldError(null);
    setErrors([]);
  }

  // Next keeps pages mounted inside a hidden <Activity>; exit edit mode, reset draft/errors, and ignore stale responses.
  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      savingRef.current = false;
      setIsSaving(false);
      setIsEditing(false);
      setDraft(notesRef.current);
      setFieldError(null);
      setErrors([]);
    },
    [],
  );

  const openEditor = () => {
    setDraft(notes ?? '');
    setFieldError(null);
    setErrors([]);
    setIsEditing(true);
  };

  const cancelEditor = () => {
    if (isSaving) return;
    requestSeqRef.current += 1;
    setDraft(notes ?? '');
    setFieldError(null);
    setErrors([]);
    setIsEditing(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingRef.current) return;

    const parsed = ReadingNotesVO.tryCreate(draft);
    if (parsed.isFailure) {
      setFieldError(getMessage(parsed.errors?.[0] ?? 'NOTES_TOO_LONG'));
      return;
    }
    const normalized = parsed.instance.value === '' ? null : parsed.instance.value;

    const seq = ++requestSeqRef.current;
    savingRef.current = true;
    setIsSaving(true);
    setFieldError(null);
    setErrors([]);

    const result = await Promise.resolve(updateReadingNotesAction(readingId, normalized)).catch(() => null);
    if (seq !== requestSeqRef.current) return;

    savingRef.current = false;
    setIsSaving(false);

    if (result === null || !result.ok) {
      setErrors(result === null ? [DEFAULT_API_ERROR] : result.errors);
      return;
    }

    setIsEditing(false);
    router.refresh();
  };

  const readingName = tBook('readingName', { number: readingNumber });

  return (
    <section className={cn('surface-paper rounded-sm p-5', isEditing && 'section-open')} aria-labelledby={headingId}>
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h2 id={headingId} className="text-lg">
          {t('title', { number: readingNumber })}
        </h2>
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <Lock className="size-3.5 shrink-0" aria-hidden />
          {t('private')}
        </span>
      </div>

      {isEditing ? (
        <form onSubmit={handleSubmit} noValidate className="mt-3 grid gap-3">
          <FormField id={textareaId} labelVariant="overline" label={t('fieldLabel')} error={fieldError ?? undefined}>
            {(control) => (
              <>
                <Textarea
                  {...control}
                  rows={5}
                  placeholder={t('placeholder')}
                  value={draft}
                  disabled={isSaving}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    if (fieldError) setFieldError(null);
                    if (errors.length > 0) setErrors([]);
                  }}
                />
                <p className="mt-1 text-right text-xs text-muted-foreground tabular-nums">
                  {t('count', {
                    count: format.number(draft.length),
                    max: format.number(NOTES_MAX_LENGTH),
                  })}
                </p>
              </>
            )}
          </FormField>

          {errors.length > 0 ? (
            <Notice tone="error">
              <p>{getErrorMessage({ errors })}</p>
            </Notice>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={cancelEditor} disabled={isSaving}>
              {t('cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={isSaving}>
              {isSaving ? t('saving') : t('save')}
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-3">
          {notes ? (
            <>
              <p className="whitespace-pre-wrap text-sm leading-[1.65]">{notes}</p>
              <Button type="button" variant="link" size="sm" className="mt-3 h-auto p-0 text-sm" onClick={openEditor}>
                {t('edit')}
              </Button>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-4">
              <p className="min-w-48 flex-1 text-sm text-muted-foreground">{t('empty', { readingName })}</p>
              <Button type="button" variant="outline" size="sm" onClick={openEditor}>
                {t('add')}
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
