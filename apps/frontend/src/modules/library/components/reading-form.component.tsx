'use client';

import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { EditionSummaryDTO } from '@literaclubs/catalog';
import type { BookPageReadingDTO } from '@literaclubs/library';
import { v } from '@/shared/components/form/validator';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/components/ui/dialog';
import { FormErrorMessage } from '@/shared/components/ui/form-error-message';
import { FormField } from '@/shared/components/ui/form-field.component';
import { fieldClassName, Input } from '@/shared/components/ui/input';
import { Notice } from '@/shared/components/ui/notice.component';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import {
  deleteReadingAction,
  updateReadingAction,
  type ActionResult,
  type UpdateReadingRequest,
} from '../data/library.actions';
import { formatReadingInputDate } from '../data/reading-date.util';
import {
  createReadingFormSchema,
  parseIntegerField,
  type ProgressMode,
  type ReadingFormData,
} from '../data/reading-form.schema';

const OTHER_EDITION_VALUE = '__other__';

export type EditionPickerActions = {
  load: (workId: string) => Promise<ActionResult<EditionSummaryDTO[]>>;
  importByIsbn: (isbn: string, workId: string) => Promise<ActionResult<EditionSummaryDTO>>;
};

export type ReadingFormProps = {
  bookId: string;
  workId: string;
  reading: BookPageReadingDTO;
  editionPicker: EditionPickerActions;
  clubField?: ReactNode;
  onCancel: () => void;
  onSaved: () => void;
  onDeleted: () => void;
};

function formatEditionOption(
  edition: EditionSummaryDTO,
  formatNumber: (value: number) => string,
  pagesLabel: (count: string) => string,
): string {
  const parts: string[] = [];
  if (edition.publisherName) {
    parts.push(edition.publisherName);
  }
  const year = edition.publishedOn?.slice(0, 4);
  if (year && /^\d{4}$/.test(year)) {
    parts.push(year);
  }
  if (edition.pageCount !== undefined) {
    parts.push(pagesLabel(formatNumber(edition.pageCount)));
  }
  return parts.length > 0 ? parts.join(' · ') : edition.title;
}

/**
 * Inline reading edit form (state 2 of `reading/a-estados.html`, including Task 0 adjustments):
 * edits page/percent progress, editable total pages, lazy-loaded work editions + ISBN import,
 * reading dates, optional `clubField`, and `"Excluir esta leitura"` with confirmation dialog.
 */
export function ReadingForm({
  workId,
  reading,
  editionPicker,
  clubField,
  onCancel,
  onSaved,
  onDeleted,
}: ReadingFormProps) {
  const t = useTranslations('library.book.form');
  const tReading = useTranslations('library.book.reading');
  const tBook = useTranslations('library.book');
  const format = useFormatter();
  const router = useRouter();

  const headingId = useId();
  const progressValueId = useId();
  const totalPagesId = useId();
  const editionId = useId();
  const isbnId = useId();
  const startedOnId = useId();
  const finishedOnId = useId();

  const [editions, setEditions] = useState<EditionSummaryDTO[]>([]);
  const [editionLoadState, setEditionLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [selectedEditionId, setSelectedEditionId] = useState<string>(reading.editionId ?? '');
  const [isbnQuery, setIsbnQuery] = useState('');
  const [isbnError, setIsbnError] = useState<string | null>(null);
  const [isImportingIsbn, setIsImportingIsbn] = useState(false);

  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteErrors, setDeleteErrors] = useState<string[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);

  const savingRef = useRef(false);
  const deletingRef = useRef(false);
  const importingRef = useRef(false);
  const saveSeqRef = useRef(0);
  const deleteSeqRef = useRef(0);
  const isbnSeqRef = useRef(0);

  const schema = useMemo(() => createReadingFormSchema({ status: reading.status }), [reading.status]);

  const form = useForm<ReadingFormData>({
    resolver: v.resolver(schema),
    mode: 'onTouched',
    defaultValues: {
      progressKind: reading.progress?.kind ?? 'page',
      progressValue: reading.progress?.value !== undefined ? String(reading.progress.value) : '',
      totalPages: reading.totalPages !== undefined ? String(reading.totalPages) : '',
      startedOn: formatReadingInputDate(reading.startedOn),
      finishedOn: formatReadingInputDate(reading.finishedOn),
    },
  });

  const { register, control, formState } = form;
  const { errors } = formState;
  const progressKind = useWatch({ control, name: 'progressKind' });

  const { load: loadEditions, importByIsbn } = editionPicker;

  useEffect(() => {
    let active = true;
    loadEditions(workId)
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setEditions(result.data);
          setEditionLoadState('ready');
        } else {
          setEditionLoadState('error');
        }
      })
      .catch(() => {
        if (!active) return;
        setEditionLoadState('error');
      });

    return () => {
      active = false;
    };
  }, [loadEditions, workId]);

  useEffect(
    () => () => {
      saveSeqRef.current += 1;
      deleteSeqRef.current += 1;
      isbnSeqRef.current += 1;
      savingRef.current = false;
      deletingRef.current = false;
      importingRef.current = false;
      setIsSaving(false);
      setIsDeleting(false);
      setIsImportingIsbn(false);
      setDeleteOpen(false);
    },
    [],
  );

  const handleModeChange = (nextMode: ProgressMode) => {
    if (isSaving || progressKind === nextMode) return;
    form.setValue('progressKind', nextMode, { shouldDirty: true });
    form.clearErrors('progressValue');
    setServerErrors([]);
  };

  const handleEditionSelect = (nextValue: string) => {
    setSelectedEditionId(nextValue);
    setIsbnError(null);
    setServerErrors([]);
    if (nextValue === '' || nextValue === OTHER_EDITION_VALUE) {
      return;
    }
    const chosen = editions.find((item) => item.editionId === nextValue);
    if (chosen?.pageCount !== undefined) {
      form.setValue('totalPages', String(chosen.pageCount), { shouldDirty: true, shouldValidate: true });
    }
  };

  const handleIsbnLookup = async () => {
    if (importingRef.current || isSaving || isDeleting) return;
    const trimmed = isbnQuery.trim();
    if (trimmed === '') {
      setIsbnError(getErrorMessage({ errors: ['INVALID_ISBN'] }));
      return;
    }

    const seq = ++isbnSeqRef.current;
    importingRef.current = true;
    setIsImportingIsbn(true);
    setIsbnError(null);

    const result = await Promise.resolve(importByIsbn(trimmed, workId)).catch(() => null);
    if (seq !== isbnSeqRef.current) return;

    importingRef.current = false;
    setIsImportingIsbn(false);

    if (result === null || !result.ok) {
      setIsbnError(getErrorMessage(result === null ? { errors: [DEFAULT_API_ERROR] } : { errors: result.errors }));
      return;
    }

    const imported = result.data;
    setEditions((prev) => {
      const exists = prev.some((item) => item.editionId === imported.editionId);
      return exists
        ? prev.map((item) => (item.editionId === imported.editionId ? imported : item))
        : [...prev, imported];
    });
    setSelectedEditionId(imported.editionId);
    setIsbnQuery('');
    setIsbnError(null);

    if (imported.pageCount !== undefined) {
      form.setValue('totalPages', String(imported.pageCount), { shouldDirty: true, shouldValidate: true });
    }
  };

  const handleIsbnKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void handleIsbnLookup();
  };

  const submitReading = async (data: ReadingFormData) => {
    if (savingRef.current) return;

    if (selectedEditionId === OTHER_EDITION_VALUE) {
      setIsbnError(t('isbnSelectHint'));
      return;
    }

    const patch: UpdateReadingRequest = {};
    const initialEditionId = reading.editionId ?? '';
    if (selectedEditionId !== initialEditionId) {
      patch.editionId = selectedEditionId === '' ? null : selectedEditionId;
    }

    const parsedTotal = data.totalPages ? parseIntegerField(data.totalPages) : undefined;
    if (parsedTotal !== undefined) {
      patch.totalPages = parsedTotal;
    } else if (reading.totalPages !== undefined) {
      patch.totalPages = null;
    }

    if (data.startedOn !== undefined) {
      patch.startedOn = data.startedOn;
    } else if (reading.startedOn !== undefined) {
      patch.startedOn = null;
    }

    if (data.finishedOn !== undefined) {
      patch.finishedOn = data.finishedOn;
    } else if (reading.finishedOn !== undefined) {
      patch.finishedOn = null;
    }

    if (data.progressValue !== undefined) {
      const progressAmount = parseIntegerField(data.progressValue);
      if (progressAmount !== undefined) {
        patch.progress = { kind: data.progressKind, value: progressAmount };
      }
    } else if (reading.progress !== undefined) {
      patch.progress = null;
    }

    const seq = ++saveSeqRef.current;
    savingRef.current = true;
    setIsSaving(true);
    setServerErrors([]);

    const result = await Promise.resolve(updateReadingAction(reading.readingId, patch)).catch(() => null);
    if (seq !== saveSeqRef.current) return;

    savingRef.current = false;
    setIsSaving(false);

    if (result === null || !result.ok) {
      setServerErrors(result === null ? [DEFAULT_API_ERROR] : result.errors);
      return;
    }

    toast(t('saved'));
    onSaved();
    router.refresh();
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    void form.handleSubmit(submitReading)(event);
  };

  const handleDeleteConfirm = async () => {
    if (deletingRef.current) return;
    const seq = ++deleteSeqRef.current;
    deletingRef.current = true;
    setIsDeleting(true);
    setDeleteErrors([]);

    const result = await Promise.resolve(deleteReadingAction(reading.readingId)).catch(() => null);
    if (seq !== deleteSeqRef.current) return;

    deletingRef.current = false;
    setIsDeleting(false);

    if (result === null || !result.ok) {
      setDeleteErrors(result === null ? [DEFAULT_API_ERROR] : result.errors);
      return;
    }

    toast(t('deleteConfirm.deleted'));
    setDeleteOpen(false);
    onDeleted();
  };

  const hasCurrentEditionOption =
    reading.editionId !== undefined && editions.some((item) => item.editionId === reading.editionId);
  const isOtherEdition = selectedEditionId === OTHER_EDITION_VALUE;
  const readingName = tBook('readingName', { number: reading.number });

  return (
    <section className="surface-paper section-open rounded-sm p-5" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h2 id={headingId} className="text-lg">
          {tReading('title', { number: reading.number })}
        </h2>
        <span className="text-xs text-muted-foreground">{tReading('editing')}</span>
      </div>

      <form onSubmit={handleFormSubmit} noValidate className="mt-3 grid gap-3">
        <div
          className="inline-flex w-fit rounded-sm border border-input bg-card p-0.5"
          role="group"
          aria-label={t('trackByLabel')}
        >
          <button
            type="button"
            aria-pressed={progressKind === 'page'}
            disabled={isSaving}
            onClick={() => handleModeChange('page')}
            className={cn(
              'cursor-pointer rounded-sm px-3 py-1 text-xs font-medium transition-[opacity,background-color,color] duration-150 disabled:cursor-not-allowed disabled:opacity-60',
              FOCUS_CLASS,
              progressKind === 'page'
                ? 'bg-primary text-primary-foreground hover:opacity-90'
                : 'bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {t('modePage')}
          </button>
          <button
            type="button"
            aria-pressed={progressKind === 'percent'}
            disabled={isSaving}
            onClick={() => handleModeChange('percent')}
            className={cn(
              'cursor-pointer rounded-sm px-3 py-1 text-xs font-medium transition-[opacity,background-color,color] duration-150 disabled:cursor-not-allowed disabled:opacity-60',
              FOCUS_CLASS,
              progressKind === 'percent'
                ? 'bg-primary text-primary-foreground hover:opacity-90'
                : 'bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {t('modePercent')}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField
            id={progressValueId}
            labelVariant="overline"
            label={progressKind === 'page' ? t('currentPage') : t('percent')}
            hint={progressKind === 'percent' ? t('percentHint') : undefined}
            error={errors.progressValue?.message}
          >
            {(controlProps) => (
              <Input
                {...controlProps}
                inputMode="numeric"
                autoComplete="off"
                disabled={isSaving}
                {...register('progressValue')}
              />
            )}
          </FormField>
          <FormField
            id={totalPagesId}
            labelVariant="overline"
            label={t('totalPages')}
            error={errors.totalPages?.message}
          >
            {(controlProps) => (
              <Input
                {...controlProps}
                inputMode="numeric"
                autoComplete="off"
                disabled={isSaving}
                {...register('totalPages')}
              />
            )}
          </FormField>
        </div>

        <FormField
          id={editionId}
          labelVariant="overline"
          label={t('edition')}
          hint={
            editionLoadState === 'loading'
              ? t('editionLoading')
              : editionLoadState === 'error'
                ? t('editionLoadError')
                : undefined
          }
        >
          {(controlProps) => (
            <select
              {...controlProps}
              value={selectedEditionId}
              disabled={isSaving || isImportingIsbn}
              onChange={(event) => handleEditionSelect(event.target.value)}
              className={cn(fieldClassName, 'h-10 cursor-pointer')}
            >
              <option value="">{t('editionEmpty')}</option>
              {reading.editionId !== undefined && !hasCurrentEditionOption ? (
                <option value={reading.editionId}>{reading.editionId}</option>
              ) : null}
              {editions.map((edition) => (
                <option key={edition.editionId} value={edition.editionId}>
                  {formatEditionOption(
                    edition,
                    (value) => format.number(value),
                    (count) => t('editionPages', { count }),
                  )}
                </option>
              ))}
              <option value={OTHER_EDITION_VALUE}>{t('otherEdition')}</option>
            </select>
          )}
        </FormField>

        {isOtherEdition ? (
          <div className="grid gap-2">
            <div className="flex flex-wrap items-end gap-2">
              <FormField
                id={isbnId}
                labelVariant="overline"
                label={t('isbnLabel')}
                error={isbnError ?? undefined}
                hideErrorText
                className="min-w-44 flex-1"
              >
                {(controlProps) => (
                  <Input
                    {...controlProps}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={t('isbnPlaceholder')}
                    value={isbnQuery}
                    disabled={isSaving || isImportingIsbn}
                    onChange={(event) => {
                      setIsbnQuery(event.target.value);
                      if (isbnError) setIsbnError(null);
                    }}
                    onKeyDown={handleIsbnKeyDown}
                  />
                )}
              </FormField>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10"
                disabled={isSaving || isImportingIsbn}
                onClick={() => void handleIsbnLookup()}
              >
                {isImportingIsbn ? t('isbnSearching') : t('isbnSearch')}
              </Button>
            </div>
            {isbnError ? <FormErrorMessage>{isbnError}</FormErrorMessage> : null}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField id={startedOnId} labelVariant="overline" label={t('startedOn')} error={errors.startedOn?.message}>
            {(controlProps) => (
              <Input
                {...controlProps}
                autoComplete="off"
                placeholder={t('datePlaceholder')}
                disabled={isSaving}
                {...register('startedOn')}
              />
            )}
          </FormField>
          <FormField
            id={finishedOnId}
            labelVariant="overline"
            label={t('finishedOn')}
            error={errors.finishedOn?.message}
          >
            {(controlProps) => (
              <Input
                {...controlProps}
                autoComplete="off"
                placeholder={t('datePlaceholder')}
                disabled={isSaving}
                {...register('finishedOn')}
              />
            )}
          </FormField>
        </div>

        {clubField ?? null}

        {serverErrors.length > 0 ? (
          <Notice tone="error">
            <p>{getErrorMessage({ errors: serverErrors })}</p>
          </Notice>
        ) : null}

        <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={isSaving || isDeleting}
            onClick={() => {
              setDeleteErrors([]);
              setDeleteOpen(true);
            }}
            className={cn(
              'mr-auto cursor-pointer text-sm text-destructive underline underline-offset-4 transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60',
              FOCUS_CLASS,
            )}
          >
            {t('deleteReading')}
          </button>
          <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={isSaving || isDeleting}>
            {t('cancel')}
          </Button>
          <Button type="submit" size="sm" disabled={isSaving || isDeleting}>
            {isSaving ? t('saving') : t('save')}
          </Button>
        </div>
      </form>

      <Dialog
        open={deleteOpen}
        onOpenChange={(next) => {
          if (isDeleting) return;
          setDeleteOpen(next);
          if (!next) setDeleteErrors([]);
        }}
      >
        <DialogContent role="alertdialog" className="max-w-md">
          <DialogTitle className="text-xl">{t('deleteConfirm.title', { number: reading.number })}</DialogTitle>
          <DialogDescription className="mt-2">{t('deleteConfirm.description', { readingName })}</DialogDescription>
          {deleteErrors.length > 0 ? (
            <Notice tone="error" className="mt-4">
              <p>{getErrorMessage({ errors: deleteErrors })}</p>
            </Notice>
          ) : null}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteOpen(false)} disabled={isDeleting}>
              {t('deleteConfirm.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleDeleteConfirm()}
              disabled={isDeleting}
            >
              {isDeleting ? t('deleteConfirm.submitting') : t('deleteConfirm.submit')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
