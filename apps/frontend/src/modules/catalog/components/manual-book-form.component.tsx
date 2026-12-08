'use client';

import { useEffect, useId, type ReactNode } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { v } from '@/shared/components/form/validator';
import { Button } from '@/shared/components/ui/button';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { Notice } from '@/shared/components/ui/notice.component';
import { getErrorMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import {
  manualBookSchema,
  parseManualAuthors,
  parseManualPageCount,
  type ManualBookFormData,
} from '../data/manual-book.schema';

export type ManualBookFormValues = {
  title: string;
  authors: string[];
  pageCount?: number;
  isbn?: string;
};

export type ManualBookFormProps = {
  initialTitle?: string;
  initialIsbn?: string;
  onSubmit: (values: ManualBookFormValues) => void | Promise<void>;
  onBack: () => void;
  submitting?: boolean;
  serverErrors?: readonly string[];
  errorNotice?: ReactNode;
  extraFields?: ReactNode;
  showHeading?: boolean;
  className?: string;
};

function fieldOfError(code: string): FieldPath<ManualBookFormData> | null {
  if (code.startsWith('WORK_TITLE_')) return 'title';
  if (code.startsWith('WORK_AUTHOR') || code.startsWith('AUTHOR_NAME_')) return 'authors';
  if (code === 'EDITION_PAGE_COUNT_INVALID') return 'pageCount';
  if (code === 'INVALID_ISBN') return 'isbn';
  return null;
}

/** Manual book registration form (state 6 of `reading/estados-gerais.html`). */
export function ManualBookForm({
  initialTitle = '',
  initialIsbn = '',
  onSubmit,
  onBack,
  submitting = false,
  serverErrors = [],
  errorNotice,
  extraFields,
  showHeading = true,
  className,
}: ManualBookFormProps) {
  const t = useTranslations('catalog.manual');
  const titleId = useId();
  const authorsId = useId();
  const pageCountId = useId();
  const isbnId = useId();

  const form = useForm<ManualBookFormData>({
    resolver: v.resolver(manualBookSchema),
    mode: 'onTouched',
    shouldFocusError: true,
    defaultValues: {
      title: initialTitle,
      authors: '',
      pageCount: '',
      isbn: initialIsbn,
    },
  });
  const { register, formState, setError } = form;
  const { errors } = formState;

  const unplacedErrors: string[] = [];
  for (const code of serverErrors) {
    if (!fieldOfError(code)) {
      unplacedErrors.push(code);
    }
  }

  useEffect(() => {
    for (const code of serverErrors) {
      const field = fieldOfError(code);
      if (field) {
        setError(field, { type: 'server', message: getErrorMessage(code) }, { shouldFocus: true });
      }
    }
  }, [serverErrors, setError]);

  const handleSubmit = form.handleSubmit(async (data) => {
    const authors = parseManualAuthors(data.authors);
    const pageCount = data.pageCount ? parseManualPageCount(data.pageCount) : undefined;
    const isbn = data.isbn?.trim() ? data.isbn.trim() : undefined;

    await onSubmit({
      title: data.title.trim(),
      authors,
      ...(pageCount !== undefined ? { pageCount } : {}),
      ...(isbn !== undefined ? { isbn } : {}),
    });
  });

  return (
    <form onSubmit={handleSubmit} noValidate className={cn('grid gap-3', className)}>
      {showHeading ? <h2 className="text-xl">{t('title')}</h2> : null}
      {errorNotice}
      {!errorNotice && unplacedErrors.length > 0 ? (
        <Notice tone="error">
          <p>{getErrorMessage({ errors: unplacedErrors })}</p>
        </Notice>
      ) : null}
      <FormField id={titleId} labelVariant="overline" label={t('fields.title')} error={errors.title?.message}>
        {(control) => <Input {...control} autoComplete="off" disabled={submitting} {...register('title')} />}
      </FormField>
      <FormField
        id={authorsId}
        labelVariant="overline"
        label={t('fields.authors')}
        hint={t('fields.authorsHint')}
        error={errors.authors?.message}
      >
        {(control) => <Input {...control} autoComplete="off" disabled={submitting} {...register('authors')} />}
      </FormField>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField
          id={pageCountId}
          labelVariant="overline"
          label={t('fields.pageCount')}
          error={errors.pageCount?.message}
        >
          {(control) => (
            <Input
              {...control}
              inputMode="numeric"
              autoComplete="off"
              placeholder={t('fields.pageCountPlaceholder')}
              disabled={submitting}
              {...register('pageCount')}
            />
          )}
        </FormField>
        <FormField id={isbnId} labelVariant="overline" label={t('fields.isbn')} error={errors.isbn?.message}>
          {(control) => (
            <Input
              {...control}
              inputMode="numeric"
              autoComplete="off"
              placeholder={t('fields.isbnPlaceholder')}
              disabled={submitting}
              {...register('isbn')}
            />
          )}
        </FormField>
      </div>
      {extraFields}
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onBack} disabled={submitting}>
          {t('back')}
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? t('submitting') : t('submit')}
        </Button>
      </div>
    </form>
  );
}
