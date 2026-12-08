'use client';

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import type { BookPageQuoteDTO } from '@literaclubs/library';
import { v } from '@/shared/components/form/validator';
import { Button } from '@/shared/components/ui/button';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { Notice } from '@/shared/components/ui/notice.component';
import { Textarea } from '@/shared/components/ui/textarea';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage } from '@/shared/i18n';
import { saveQuoteAction, updateQuoteAction } from '../data/library.actions';
import { createQuoteFormSchema, parseQuotePage, type QuoteFormData } from '../data/quote.schema';
import { VisibilityChoice } from './visibility-choice.component';

export type QuoteFormProps =
  | {
      mode: 'create';
      bookId: string;
      readingId?: string;
      totalPages?: number;
      onCancel: () => void;
      onSaved: () => void;
    }
  | {
      mode: 'edit';
      quote: BookPageQuoteDTO;
      totalPages?: number;
      onCancel: () => void;
      onSaved: () => void;
    };

/**
 * Inline quote create/edit form (state 4 of `reading/a-estados.html`):
 * validates text, required page, optional reading `totalPages` limit, and `"Quem vê"` (`private` default),
 * calling `saveQuoteAction` or `updateQuoteAction` and refreshing on success.
 */
export function QuoteForm(props: QuoteFormProps) {
  const t = useTranslations('library.quotes.form');
  const router = useRouter();
  const textId = useId();
  const pageId = useId();

  const [isSaving, setIsSaving] = useState(false);
  const [serverErrors, setServerErrors] = useState<string[]>([]);

  const savingRef = useRef(false);
  const requestSeqRef = useRef(0);

  const schema = useMemo(() => createQuoteFormSchema({ totalPages: props.totalPages }), [props.totalPages]);

  const form = useForm<QuoteFormData>({
    resolver: v.resolver(schema),
    mode: 'onTouched',
    defaultValues:
      props.mode === 'edit'
        ? {
            text: props.quote.text,
            page: String(props.quote.page),
            visibility: props.quote.visibility,
          }
        : {
            text: '',
            page: '',
            visibility: 'private',
          },
  });

  const {
    register,
    control,
    formState: { errors },
  } = form;
  const visibility = useWatch({ control, name: 'visibility' });

  // Next keeps pages mounted inside a hidden <Activity>; ignore stale responses and reset transient state.
  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      savingRef.current = false;
      setIsSaving(false);
      setServerErrors([]);
    },
    [],
  );

  const submitQuote = async (data: QuoteFormData) => {
    if (savingRef.current) return;

    const text = data.text?.trim();
    const parsedPage = data.page ? parseQuotePage(data.page) : undefined;
    if (!text || parsedPage === undefined) return;

    const seq = ++requestSeqRef.current;
    savingRef.current = true;
    setIsSaving(true);
    setServerErrors([]);

    const result = await Promise.resolve(
      props.mode === 'create'
        ? saveQuoteAction(props.bookId, {
            ...(props.readingId ? { readingId: props.readingId } : {}),
            text,
            page: parsedPage,
            visibility: data.visibility,
          })
        : updateQuoteAction(props.quote.quoteId, {
            text,
            page: parsedPage,
            visibility: data.visibility,
          }),
    ).catch(() => null);

    if (seq !== requestSeqRef.current) return;

    savingRef.current = false;
    setIsSaving(false);

    if (result === null || !result.ok) {
      setServerErrors(result === null ? [DEFAULT_API_ERROR] : result.errors);
      return;
    }

    form.reset();
    props.onSaved();
    router.refresh();
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    void form.handleSubmit(submitQuote)(event);
  };

  const handleCancel = () => {
    if (isSaving) return;
    requestSeqRef.current += 1;
    form.reset();
    setServerErrors([]);
    props.onCancel();
  };

  return (
    <form onSubmit={handleFormSubmit} noValidate className="grid gap-3">
      <FormField id={textId} labelVariant="overline" label={t('textLabel')} error={errors.text?.message}>
        {(controlProps) => (
          <Textarea
            {...controlProps}
            rows={3}
            placeholder={t('textPlaceholder')}
            disabled={isSaving}
            {...register('text')}
          />
        )}
      </FormField>

      <div className="flex flex-wrap items-start gap-3">
        <FormField
          id={pageId}
          labelVariant="overline"
          label={t('pageLabel')}
          error={errors.page?.message}
          className="w-32 shrink-0"
        >
          {(controlProps) => (
            <Input {...controlProps} inputMode="numeric" autoComplete="off" disabled={isSaving} {...register('page')} />
          )}
        </FormField>

        <VisibilityChoice
          value={visibility}
          onChange={(next) => {
            form.setValue('visibility', next, { shouldDirty: true });
            if (serverErrors.length > 0) setServerErrors([]);
          }}
          disabled={isSaving}
          className="min-w-48 flex-1"
        />
      </div>

      {serverErrors.length > 0 ? (
        <Notice tone="error">
          <p>{getErrorMessage({ errors: serverErrors })}</p>
        </Notice>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={handleCancel} disabled={isSaving}>
          {t('cancel')}
        </Button>
        <Button type="submit" size="sm" disabled={isSaving}>
          {isSaving
            ? props.mode === 'create'
              ? t('savingNew')
              : t('savingEdit')
            : props.mode === 'create'
              ? t('saveNew')
              : t('saveEdit')}
        </Button>
      </div>
    </form>
  );
}
