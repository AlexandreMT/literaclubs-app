'use client';

import { useId, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { useLocale, useTranslations } from 'next-intl';
import type { ClubReadingStageViewDTO } from '@literaclubs/club';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import { v } from '@/shared/components/form/validator';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import type { SaveStageBody } from '../data/club-reading-api.client';
import { removeStageAction, saveStageAction, type ClubReadingActionResult } from '../data/club-reading.actions';
import { clubReadingErrorMessage } from '../data/club-reading-error.util';
import { timeZoneLabelParts } from '../data/club-option.util';
import { formatDocumentSize, stageAnchorFor, type StageAnchor } from '../data/club-reading-schedule.util';
import { clubReadingStageSchema } from '../data/club-reading-stage.schema';
import { useReadingDates } from '../hooks/use-reading-dates';
import { ClubReadingConfirmDialog } from './club-reading-confirm-dialog.component';
import { ClubReadingMaterialsEditor } from './club-reading-materials-editor.component';

/** What a manager's stage needs beyond the stage itself. */
export type ClubReadingStageManage = {
  totalPages: number | null;
  /** The club's zone: the discussion day and time are typed in it. */
  timeZone: string;
  /** The reading start, edited along with stage 1. */
  readingStartsOn: string;
  /** `false` when the reading has one stage: "Remover etapa" is absent. */
  removable: boolean;
};

/** The stage form as typed: every field is text. */
export type ClubReadingStageDraft = {
  pageFrom: string;
  pageTo: string;
  chapterFrom: string;
  chapterTo: string;
  discussionDate: string;
  discussionTime: string;
  startsOn: string;
};

/**
 * Stage 1 of a reading that does not exist yet (the start form): the button reads `label`, and "Salvar" hands the
 * stage and the start to `save` instead of saving a stage. On success the editor stays as it is: the caller moves on.
 */
export type ClubReadingStagePublish = {
  label: string;
  /** Shown where a saved stage has its materials (an unsaved reading has none yet). */
  hint: string;
  pendingLabel: string;
  save(body: Required<Omit<SaveStageBody, 'expectedUpdatedAt'>>): Promise<ClubReadingActionResult<unknown>>;
};

/**
 * A saved reading's stage, with the reading's `updatedAt` as the page loaded it (sent back so an edit over a newer
 * save answers `CLUB_READING_CONFLICT`), or (with `readingSlug: null`) the first stage of one being started.
 */
type ClubReadingStageTarget =
  | { readingSlug: string; readingUpdatedAt: string; publish?: undefined }
  | { readingSlug: null; readingUpdatedAt?: undefined; publish: ClubReadingStagePublish };

export type ClubReadingStageEditorProps = ClubReadingStageTarget & {
  clubSlug: string;
  position: number;
  /** The current stage keeps its wine number while edited. */
  current: boolean;
  /** `null` for a stage not saved yet: its materials are disabled and it cannot be removed. */
  stage: ClubReadingStageViewDTO | null;
  draft: ClubReadingStageDraft;
  manage: ClubReadingStageManage;
  /** The line under the discussion (where the stage starts, or where the suggestion came from). */
  discussionHint: string | null;
  onClose(): void;
};

type ApiError = { anchor: StageAnchor; message: string; conflict: boolean };

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const LABEL_CLASS = 'overline-label text-[0.625rem] leading-[1.2] text-muted-foreground';

/** A saved stage as the form opens it: pages, chapters, and the discussion as the club's calendar reads it. */
export function stageDraftOf(stage: ClubReadingStageViewDTO, readingStartsOn: string): ClubReadingStageDraft {
  return {
    pageFrom: String(stage.pageFrom),
    pageTo: String(stage.pageTo),
    chapterFrom: stage.chapterFrom === null ? '' : String(stage.chapterFrom),
    chapterTo: stage.chapterTo === null ? '' : String(stage.chapterTo),
    discussionDate: stage.discussionLocal.date,
    discussionTime: stage.discussionLocal.time,
    startsOn: readingStartsOn,
  };
}

/**
 * A stage opened for editing in place (`section-open` of `b-criador.html`): pages, optional chapters, the
 * discussion day and time (and the reading start on stage 1), then the stage's materials, which save on their own.
 * "Salvar" validates with the schema before calling the API; an API error shows under the field its code names.
 */
export function ClubReadingStageEditor({
  clubSlug,
  readingSlug,
  readingUpdatedAt,
  position,
  current,
  stage,
  draft,
  manage,
  discussionHint,
  onClose,
  publish,
}: ClubReadingStageEditorProps) {
  const t = useTranslations('club.reading.edit');
  const locale = useLocale();
  const router = useRouter();
  const dates = useReadingDates();
  const ids = {
    form: useId(),
    heading: useId(),
    pageFrom: useId(),
    pageTo: useId(),
    chapterFrom: useId(),
    chapterTo: useId(),
    date: useId(),
    time: useId(),
    startsOn: useId(),
    pagesError: useId(),
    chaptersError: useId(),
    discussionError: useId(),
    startsOnError: useId(),
  };
  const [apiError, setApiError] = useState<ApiError | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  // A published reading keeps its button pending until the caller's navigation lands: a second click never
  // starts the same reading twice.
  const [published, setPublished] = useState(false);
  const form = useForm<ClubReadingStageDraft>({
    // The schema reads the typed text and answers the parsed values; the submit handler takes either.
    resolver: v.resolver(clubReadingStageSchema(manage.totalPages)) as unknown as Resolver<ClubReadingStageDraft>,
    defaultValues: draft,
  });
  const { errors, isSubmitting: saving } = form.formState;
  const isSubmitting = saving || published;
  const [pageFrom, pageTo, chapterFrom, chapterTo] = useWatch({
    control: form.control,
    name: ['pageFrom', 'pageTo', 'chapterFrom', 'chapterTo'],
  });
  const isFirst = position === 1;
  const removable = stage !== null && manage.removable;

  const errorAt = (anchor: StageAnchor) => (apiError?.anchor === anchor ? apiError.message : undefined);
  const pagesError = errors.pageFrom?.message ?? errors.pageTo?.message ?? errorAt('pages');
  const chaptersError = errors.chapterFrom?.message ?? errors.chapterTo?.message ?? errorAt('chapters');
  const discussionError = errors.discussionDate?.message ?? errors.discussionTime?.message ?? errorAt('discussion');
  const startsOnError = errorAt('startsOn');
  const zoneLabel =
    manage.timeZone === DISPLAY_TIME_ZONE
      ? null
      : t('timeZone', timeZoneLabelParts(manage.timeZone, locale, new Date()));
  const chaptersHint = [pageFrom, pageTo, chapterFrom, chapterTo].every((value) => value.trim() !== '')
    ? t('chaptersHint', { pageFrom, pageTo, chapterFrom, chapterTo })
    : null;

  const cancel = () => {
    form.reset(draft);
    setApiError(null);
    onClose();
  };

  const submit = form.handleSubmit(async (values) => {
    if (published) return;
    setApiError(null);
    const startsOn = form.getValues('startsOn');
    if (isFirst && !DATE_PATTERN.test(startsOn)) {
      setApiError({ anchor: 'startsOn', message: getMessage('CLUB_READING_STARTS_ON_INVALID'), conflict: false });
      return;
    }
    const stageFields = {
      pageFrom: Number(values.pageFrom),
      pageTo: Number(values.pageTo),
      chapterFrom: wholeOrNull(values.chapterFrom),
      chapterTo: wholeOrNull(values.chapterTo),
      discussionDate: String(values.discussionDate),
      discussionTime: String(values.discussionTime),
    };
    const result = await (
      readingSlug === null
        ? publish.save({ stage: stageFields, startsOn })
        : saveStageAction(
            clubSlug,
            readingSlug,
            { stage: stageFields, ...(isFirst ? { startsOn } : {}), expectedUpdatedAt: readingUpdatedAt },
            stage?.id,
          )
    ).catch(() => null);
    if (result?.ok && readingSlug === null) {
      setPublished(true);
      return;
    }
    if (result?.ok) {
      form.reset(draft);
      onClose();
      router.refresh();
      return;
    }
    const failure = result ?? { errors: [DEFAULT_API_ERROR], details: [] };
    const code = failure.errors[0] ?? DEFAULT_API_ERROR;
    setApiError({
      anchor: stageAnchorFor(code),
      message: clubReadingErrorMessage(failure, {
        date: dates.day,
        size: (bytes) => formatDocumentSize(bytes, locale),
      }),
      conflict: code === 'CLUB_READING_CONFLICT',
    });
  });

  return (
    <div>
      <div className="grid grid-cols-[2rem_1fr_auto] items-baseline gap-x-3">
        <span
          className={cn(
            'font-display text-2xl leading-none font-semibold',
            current ? 'text-wine' : 'text-muted-foreground',
          )}
        >
          {position}
        </span>
        <h2 id={ids.heading} className="text-lg">
          {t('stageTitle', { position })}
        </h2>
        <span className="text-xs text-muted-foreground">{t('editing')}</span>
      </div>

      <div className="mt-5 grid gap-4">
        <form id={ids.form} onSubmit={submit} noValidate aria-labelledby={ids.heading} className="grid gap-4">
          <StageFieldset legend={t('excerpt')} error={pagesError} errorId={ids.pagesError}>
            <StageInput
              id={ids.pageFrom}
              label={t('pageFrom')}
              inputMode="numeric"
              invalid={errors.pageFrom !== undefined || errorAt('pages') !== undefined}
              describedBy={pagesError === undefined ? undefined : ids.pagesError}
              {...form.register('pageFrom', { onChange: () => setApiError(null) })}
            />
            <StageInput
              id={ids.pageTo}
              label={t('pageTo')}
              inputMode="numeric"
              invalid={errors.pageTo !== undefined || errorAt('pages') !== undefined}
              describedBy={pagesError === undefined ? undefined : ids.pagesError}
              {...form.register('pageTo', { onChange: () => setApiError(null) })}
            />
          </StageFieldset>

          <StageFieldset
            legend={
              <>
                {t('chapters')} <span className="font-normal text-muted-foreground">{t('optional')}</span>
              </>
            }
            error={chaptersError}
            errorId={ids.chaptersError}
            hint={chaptersHint}
          >
            <StageInput
              id={ids.chapterFrom}
              label={t('chapterFrom')}
              inputMode="numeric"
              placeholder="—"
              invalid={errors.chapterFrom !== undefined || errorAt('chapters') !== undefined}
              describedBy={chaptersError === undefined ? undefined : ids.chaptersError}
              {...form.register('chapterFrom', { onChange: () => setApiError(null) })}
            />
            <StageInput
              id={ids.chapterTo}
              label={t('chapterTo')}
              inputMode="numeric"
              placeholder="—"
              invalid={errors.chapterTo !== undefined || errorAt('chapters') !== undefined}
              describedBy={chaptersError === undefined ? undefined : ids.chaptersError}
              {...form.register('chapterTo', { onChange: () => setApiError(null) })}
            />
          </StageFieldset>

          <StageFieldset
            legend={t('discussion')}
            error={discussionError}
            errorId={ids.discussionError}
            hint={discussionHint}
          >
            <StageInput
              id={ids.date}
              label={t('date')}
              type="date"
              invalid={errors.discussionDate !== undefined || errorAt('discussion') !== undefined}
              describedBy={discussionError === undefined ? undefined : ids.discussionError}
              {...form.register('discussionDate', { onChange: () => setApiError(null) })}
            />
            <StageInput
              id={ids.time}
              label={t('time')}
              zone={zoneLabel}
              type="time"
              invalid={errors.discussionTime !== undefined || errorAt('discussion') !== undefined}
              describedBy={discussionError === undefined ? undefined : ids.discussionError}
              {...form.register('discussionTime', { onChange: () => setApiError(null) })}
            />
          </StageFieldset>

          {isFirst ? (
            <div>
              <StageInput
                id={ids.startsOn}
                label={t('startsOn')}
                type="date"
                invalid={startsOnError !== undefined}
                describedBy={startsOnError === undefined ? undefined : ids.startsOnError}
                className="max-w-[calc(50%-0.375rem)]"
                {...form.register('startsOn', { onChange: () => setApiError(null) })}
              />
              {startsOnError !== undefined ? (
                <p id={ids.startsOnError} role="alert" className="mt-1.5 text-xs text-destructive">
                  {startsOnError}
                </p>
              ) : null}
            </div>
          ) : null}
        </form>

        {readingSlug === null ? (
          <p className="text-xs text-muted-foreground">{publish?.hint}</p>
        ) : (
          <ClubReadingMaterialsEditor
            clubSlug={clubSlug}
            readingSlug={readingSlug}
            stageId={stage?.id ?? null}
            materials={stage?.materials ?? []}
            disabled={stage === null}
          />
        )}
      </div>

      {apiError?.anchor === 'form' ? (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-destructive">
          <p>{apiError.message}</p>
          {apiError.conflict ? (
            <button
              type="button"
              onClick={() => router.refresh()}
              className={cn(
                'cursor-pointer rounded-sm text-sm text-primary underline underline-offset-4 transition-[opacity,background-color,color] duration-150 hover:opacity-90',
                FOCUS_CLASS,
              )}
            >
              {t('reload')}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className={cn('mt-4 flex flex-wrap items-center gap-2', removable ? 'justify-between' : 'justify-end')}>
        {removable ? (
          <button
            type="button"
            onClick={() => setRemoveOpen(true)}
            className={cn(
              'cursor-pointer rounded-sm text-sm text-destructive underline underline-offset-4 transition-[opacity,background-color,color] duration-150 hover:opacity-90',
              FOCUS_CLASS,
            )}
          >
            {t('removeStage')}
          </button>
        ) : null}
        <span className="flex gap-2">
          <Button type="button" variant="outline" onClick={cancel} disabled={isSubmitting}>
            {t('cancel')}
          </Button>
          <Button type="submit" form={ids.form} disabled={isSubmitting}>
            {publish !== undefined
              ? isSubmitting
                ? publish.pendingLabel
                : publish.label
              : isSubmitting
                ? t('saving')
                : t('save')}
          </Button>
        </span>
      </div>

      {stage !== null && removable && readingSlug !== null ? (
        <ClubReadingConfirmDialog
          open={removeOpen}
          onOpenChange={setRemoveOpen}
          tone="destructive"
          title={t('removeStageDialog.title', { position })}
          description={t('removeStageDialog.description')}
          confirmLabel={t('removeStageDialog.confirm')}
          pendingLabel={t('removeStageDialog.pending')}
          cancelLabel={t('cancel')}
          onConfirm={() => removeStageAction(clubSlug, readingSlug, stage.id, readingUpdatedAt)}
          onDone={() => {
            onClose();
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function StageFieldset({
  legend,
  error,
  errorId,
  hint,
  children,
}: {
  legend: ReactNode;
  error: string | undefined;
  errorId: string;
  hint?: string | null;
  children: ReactNode;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div className="grid grid-cols-2 gap-3">{children}</div>
      {hint ? <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p> : null}
      {error !== undefined ? (
        <p id={errorId} role="alert" className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

type StageInputProps = Omit<React.ComponentPropsWithRef<'input'>, 'id' | 'aria-invalid'> & {
  id: string;
  label: string;
  /** The club's zone beside the label, when it is not the display zone. */
  zone?: string | null;
  invalid: boolean;
  describedBy: string | undefined;
};

function StageInput({ id, label, zone, invalid, describedBy, className, ...input }: StageInputProps) {
  return (
    <label htmlFor={id} className={cn('grid min-w-0 gap-1.5', className)}>
      <span className={LABEL_CLASS}>
        {label}
        {zone ? <span className="font-normal tracking-normal normal-case"> · {zone}</span> : null}
      </span>
      <Input id={id} aria-invalid={invalid} aria-describedby={describedBy} {...input} />
    </label>
  );
}

function wholeOrNull(value: unknown): number | null {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || value.trim() === '') return null;
  return Number(value);
}
