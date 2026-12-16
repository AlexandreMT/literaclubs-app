'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useLocale, useTranslations } from 'next-intl';
import type { ClubReadingMaterialViewDTO } from '@literaclubs/club';
import { v } from '@/shared/components/form/validator';
import { Button } from '@/shared/components/ui/button';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getMessage } from '@/shared/i18n';
import { removeMaterialAction } from '../data/club-reading.actions';
import { CLUB_READING_DOCUMENT_MAX_BYTES, CLUB_READING_DOCUMENT_TYPES } from '../data/club.constant';
import { clubReadingErrorMessage } from '../data/club-reading-error.util';
import {
  clubReadingMaterialSchema,
  materialTitleOf,
  type ClubReadingMaterialFormData,
} from '../data/club-reading-material.schema';
import { formatDocumentSize } from '../data/club-reading-schedule.util';
import { useMaterialUpload } from '../hooks/use-material-upload';
import { useReadingDates } from '../hooks/use-reading-dates';
import { ClubReadingMaterialRow } from './club-reading-material-row.component';

export type ClubReadingMaterialsEditorProps = {
  clubSlug: string;
  readingSlug: string;
  /** The stage the materials belong to; `null` for the materials of the whole reading. */
  stageId: string | null;
  materials: ClubReadingMaterialViewDTO[];
  /** A stage not saved yet: the block is disabled, with "Salve a etapa para adicionar materiais". */
  disabled?: boolean;
  /** Names the block when a heading already shows above it (a dialog title); the block then shows none. */
  label?: string;
};

type Failure = { errors: string[]; details: unknown[] };

const LINK_DEFAULTS: ClubReadingMaterialFormData = { title: '', url: '', description: '' };

/**
 * "Materiais desta etapa" inside the stage editor, or the materials of the whole reading: each material saves (or goes away) on its own, apart from the
 * stage's Cancelar and Salvar, so a file never waits without an owner. A file is checked for size and type here
 * before it is sent; the server checks again.
 */
export function ClubReadingMaterialsEditor({
  clubSlug,
  readingSlug,
  stageId,
  materials,
  disabled = false,
  label,
}: ClubReadingMaterialsEditorProps) {
  const t = useTranslations('club.reading.edit.materials');
  const locale = useLocale();
  const router = useRouter();
  const dates = useReadingDates();
  const headingId = useId();
  const fileInputId = useId();
  const linkTitleId = useId();
  const linkUrlId = useId();
  const linkDescriptionId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { upload, progress } = useMaterialUpload(clubSlug, readingSlug);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const form = useForm<ClubReadingMaterialFormData>({
    resolver: v.resolver(clubReadingMaterialSchema),
    defaultValues: LINK_DEFAULTS,
  });
  const { errors, isSubmitting } = form.formState;

  // The page may stay mounted and hidden: leaving it discards the open link draft and the last refusal.
  useEffect(
    () => () => {
      form.reset(LINK_DEFAULTS);
      setLinkOpen(false);
      setRefusal(null);
    },
    [form],
  );

  /** A new material's form: the stage it goes to, or none for the whole reading. */
  const materialForm = () => {
    const body = new FormData();
    if (stageId !== null) body.set('stageId', stageId);
    return body;
  };
  const uploading = progress !== null;
  const messageOf = (failure: Failure) =>
    clubReadingErrorMessage(failure, { date: dates.day, size: (bytes) => formatDocumentSize(bytes, locale) });

  const pick = async (file: File | undefined) => {
    if (file === undefined || disabled) return;
    if (!CLUB_READING_DOCUMENT_TYPES.includes(file.type)) {
      setRefusal(messageOf({ errors: ['DOCUMENT_INVALID_TYPE'], details: [] }));
      return;
    }
    if (file.size > CLUB_READING_DOCUMENT_MAX_BYTES) {
      setRefusal(
        messageOf({ errors: ['DOCUMENT_TOO_LARGE'], details: [{ maxBytes: CLUB_READING_DOCUMENT_MAX_BYTES }] }),
      );
      return;
    }
    setRefusal(null);
    const body = materialForm();
    body.set('title', materialTitleOf(file.name));
    body.set('file', file, file.name);
    const result = await upload(body);
    if (result.ok) router.refresh();
    else setRefusal(messageOf(result));
  };

  const closeLink = () => {
    form.reset(LINK_DEFAULTS);
    setLinkOpen(false);
  };

  const addLink = form.handleSubmit(async (values) => {
    if (disabled) return;
    const url = values.url?.trim() ?? '';
    if (url === '') {
      form.setError('url', { message: getMessage('CLUB_READING_MATERIAL_URL_INVALID') });
      return;
    }
    setRefusal(null);
    const body = materialForm();
    body.set('title', values.title);
    body.set('url', url);
    if (values.description) body.set('description', values.description);
    const result = await upload(body);
    if (result.ok) {
      closeLink();
      router.refresh();
    } else {
      setRefusal(messageOf(result));
    }
  });

  const remove = async (material: ClubReadingMaterialViewDTO) => {
    setRefusal(null);
    setRemoving(material.id);
    const result = await removeMaterialAction(clubSlug, readingSlug, material.id).catch(() => null);
    setRemoving(null);
    if (result?.ok) router.refresh();
    else setRefusal(messageOf(result ?? { errors: [DEFAULT_API_ERROR], details: [] }));
  };

  return (
    <section aria-label={label} aria-labelledby={label === undefined ? headingId : undefined}>
      {label === undefined ? (
        <p id={headingId} className="overline-label mb-2 text-muted-foreground">
          {t('heading')}
        </p>
      ) : null}
      {materials.length > 0 ? (
        <ul>
          {materials.map((material) => (
            <ClubReadingMaterialRow
              key={material.id}
              clubSlug={clubSlug}
              readingSlug={readingSlug}
              material={material}
              trailing={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('remove', { title: material.title })}
                  disabled={removing !== null}
                  onClick={() => void remove(material)}
                  className="shrink-0 text-muted-foreground"
                >
                  <X className="size-4" aria-hidden />
                </Button>
              }
            />
          ))}
        </ul>
      ) : disabled ? null : (
        <p className="text-sm text-muted-foreground">{stageId === null ? t('wholeEmpty') : t('empty')}</p>
      )}

      <input
        ref={fileInputRef}
        id={fileInputId}
        type="file"
        accept={CLUB_READING_DOCUMENT_TYPES.join(',')}
        aria-label={t('fileLabel')}
        className="sr-only"
        tabIndex={-1}
        disabled={disabled || uploading}
        onChange={(event) => {
          void pick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />

      {linkOpen && !disabled ? (
        <form onSubmit={addLink} noValidate className="mt-3 grid gap-3 rounded-sm border bg-background p-4">
          <FormField id={linkTitleId} label={t('link.title')} labelVariant="overline" error={errors.title?.message}>
            {(control) => <Input {...control} {...form.register('title')} />}
          </FormField>
          <FormField id={linkUrlId} label={t('link.url')} labelVariant="overline" error={errors.url?.message}>
            {(control) => <Input {...control} type="url" inputMode="url" {...form.register('url')} />}
          </FormField>
          <FormField
            id={linkDescriptionId}
            label={t('link.description')}
            labelVariant="overline"
            error={errors.description?.message}
          >
            {(control) => <Input {...control} {...form.register('description')} />}
          </FormField>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={closeLink} disabled={isSubmitting}>
              {t('link.cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={isSubmitting}>
              {isSubmitting ? t('link.saving') : t('link.save')}
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {t('upload')}
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setLinkOpen(true)}>
            {t('addLink')}
          </Button>
        </div>
      )}

      {uploading ? (
        <div className="mt-3">
          <span role="status" className="text-xs text-muted-foreground">
            {t('uploading', { percent: progress })}
          </span>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
          </div>
        </div>
      ) : null}

      {refusal !== null ? (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {refusal}
        </p>
      ) : null}
      <p className="mt-1.5 text-xs text-muted-foreground">{disabled ? t('unsaved') : t('hint')}</p>
    </section>
  );
}
