'use client';

import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import type { ReadingGoalProgressDTO } from '@literaclubs/gamification';
import { v } from '@/shared/components/form/validator';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/components/ui/dialog';
import { FormField } from '@/shared/components/ui/form-field.component';
import { fieldClassName, Input } from '@/shared/components/ui/input';
import { Notice } from '@/shared/components/ui/notice.component';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage, getMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { removeGoalAction, setGoalAction, setGoalsEnabledAction } from '../data/goals.actions';
import {
  createReadingGoalSchema,
  parseGoalTarget,
  parseGoalYear,
  type ReadingGoalFormData,
} from '../data/reading-goal.schema';

export type ReadingGoalDialogProps = {
  progress: ReadingGoalProgressDTO;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
};

type PendingAction = 'save' | 'remove' | 'disable' | null;

type SetFieldError = (field: keyof ReadingGoalFormData, code: string) => void;

/**
 * "Meta pessoal" dialog (state 17 of `reading/estados-gerais.html`):
 * edits target books and year (current or next UTC year), removes the year's goal,
 * or turns personal reading goals off completely.
 */
export function ReadingGoalDialog({ progress, open: controlledOpen, onOpenChange, trigger }: ReadingGoalDialogProps) {
  const t = useTranslations('goals.dialog');
  const router = useRouter();

  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);

  const busyRef = useRef(false);
  const requestSeqRef = useRef(0);
  const openRef = useRef(open);
  const onOpenChangeRef = useRef(onOpenChange);

  useEffect(() => {
    openRef.current = open;
    onOpenChangeRef.current = onOpenChange;
  });

  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };

  const resetTransient = () => {
    requestSeqRef.current += 1;
    busyRef.current = false;
    setPendingAction(null);
    setServerErrors([]);
  };

  // Next keeps pages mounted inside a hidden <Activity>; close and ignore stale responses on hide.
  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      busyRef.current = false;
      setPendingAction(null);
      setServerErrors([]);
      setInternalOpen(false);
      if (openRef.current) {
        onOpenChangeRef.current?.(false);
      }
    },
    [],
  );

  const handleOpenChange = (next: boolean) => {
    if (!next && busyRef.current) return;
    setOpen(next);
    resetTransient();
  };

  const finishSuccess = () => {
    setOpen(false);
    resetTransient();
    router.refresh();
  };

  const handleSave = async (year: number, targetBooks: number, setFieldError: SetFieldError) => {
    if (busyRef.current) return;
    const seq = ++requestSeqRef.current;
    busyRef.current = true;
    setPendingAction('save');
    setServerErrors([]);

    const result = await Promise.resolve(setGoalAction(year, targetBooks)).catch(() => null);
    if (seq !== requestSeqRef.current) return;

    busyRef.current = false;
    setPendingAction(null);

    if (result === null || !result.ok) {
      const codes = result === null ? [DEFAULT_API_ERROR] : result.errors;
      const unplaced: string[] = [];
      for (const code of codes) {
        if (code === 'GOAL_TARGET_INVALID') setFieldError('targetBooks', code);
        else if (code === 'GOAL_YEAR_INVALID') setFieldError('year', code);
        else unplaced.push(code);
      }
      if (unplaced.length > 0) setServerErrors(unplaced);
      return;
    }

    finishSuccess();
  };

  const handleRemove = async (year: number) => {
    if (busyRef.current) return;
    const seq = ++requestSeqRef.current;
    busyRef.current = true;
    setPendingAction('remove');
    setServerErrors([]);

    const result = await Promise.resolve(removeGoalAction(year)).catch(() => null);
    if (seq !== requestSeqRef.current) return;

    busyRef.current = false;
    setPendingAction(null);

    if (result === null || !result.ok) {
      setServerErrors(result === null ? [DEFAULT_API_ERROR] : result.errors);
      return;
    }

    finishSuccess();
  };

  const handleDisable = async () => {
    if (busyRef.current) return;
    const seq = ++requestSeqRef.current;
    busyRef.current = true;
    setPendingAction('disable');
    setServerErrors([]);

    const result = await Promise.resolve(setGoalsEnabledAction(false)).catch(() => null);
    if (seq !== requestSeqRef.current) return;

    busyRef.current = false;
    setPendingAction(null);

    if (result === null || !result.ok) {
      setServerErrors(result === null ? [DEFAULT_API_ERROR] : result.errors);
      return;
    }

    finishSuccess();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent className="max-w-md">
        <DialogTitle className="text-xl">{t('title')}</DialogTitle>
        <DialogDescription className="mt-1">{t('description')}</DialogDescription>

        {open ? (
          <ReadingGoalForm
            key={`${progress.year}:${progress.target ?? ''}`}
            progress={progress}
            pendingAction={pendingAction}
            serverErrors={serverErrors}
            onClearServerErrors={() => setServerErrors([])}
            onCancel={() => handleOpenChange(false)}
            onSubmitGoal={handleSave}
            onRemoveGoal={handleRemove}
            onDisableGoals={handleDisable}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ReadingGoalForm({
  progress,
  pendingAction,
  serverErrors,
  onClearServerErrors,
  onCancel,
  onSubmitGoal,
  onRemoveGoal,
  onDisableGoals,
}: {
  progress: ReadingGoalProgressDTO;
  pendingAction: PendingAction;
  serverErrors: string[];
  onClearServerErrors: () => void;
  onCancel: () => void;
  onSubmitGoal: (year: number, targetBooks: number, setFieldError: SetFieldError) => Promise<void>;
  onRemoveGoal: (year: number) => Promise<void>;
  onDisableGoals: () => Promise<void>;
}) {
  const t = useTranslations('goals.dialog');
  const targetBooksId = useId();
  const yearId = useId();

  const schema = useMemo(() => createReadingGoalSchema(), []);
  const yearOptions = [progress.year, progress.year + 1];

  const form = useForm<ReadingGoalFormData>({
    resolver: v.resolver(schema),
    mode: 'onTouched',
    defaultValues: {
      targetBooks: progress.target !== undefined ? String(progress.target) : '',
      year: String(progress.year),
    },
  });

  const {
    register,
    control,
    setError,
    formState: { errors },
  } = form;

  const watchedYear = useWatch({ control, name: 'year' }) ?? String(progress.year);
  const selectedYear = parseGoalYear(watchedYear) ?? progress.year;
  const hasGoalForSelectedYear = selectedYear === progress.year && progress.target !== undefined;
  const isBusy = pendingAction !== null;

  const setFieldError: SetFieldError = (field, code) => {
    setError(field, { type: 'server', message: getMessage(code) }, { shouldFocus: true });
  };

  const handleValidSubmit = async (data: ReadingGoalFormData) => {
    const parsedTarget = data.targetBooks ? parseGoalTarget(data.targetBooks) : undefined;
    const parsedYear = parseGoalYear(data.year);
    if (parsedTarget === undefined || parsedYear === undefined) return;
    await onSubmitGoal(parsedYear, parsedTarget, setFieldError);
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    onClearServerErrors();
    void form.handleSubmit(handleValidSubmit)(event);
  };

  const targetField = register('targetBooks', {
    onChange: () => {
      if (serverErrors.length > 0) onClearServerErrors();
    },
  });
  const yearField = register('year', {
    onChange: () => {
      if (serverErrors.length > 0) onClearServerErrors();
    },
  });

  return (
    <form onSubmit={handleFormSubmit} noValidate className="mt-4 grid gap-3">
      <div className="flex flex-wrap items-start gap-3">
        <FormField
          id={targetBooksId}
          labelVariant="overline"
          label={t('targetLabel')}
          error={errors.targetBooks?.message}
          className="w-32"
        >
          {(fieldControl) => (
            <Input
              {...fieldControl}
              inputMode="numeric"
              autoComplete="off"
              placeholder={t('targetPlaceholder')}
              disabled={isBusy}
              {...targetField}
            />
          )}
        </FormField>

        <FormField
          id={yearId}
          labelVariant="overline"
          label={t('yearLabel')}
          error={errors.year?.message}
          className="min-w-28 flex-1"
        >
          {(fieldControl) => (
            <select
              {...fieldControl}
              disabled={isBusy}
              className={cn(fieldClassName, 'h-10 cursor-pointer')}
              {...yearField}
            >
              {yearOptions.map((optionYear) => (
                <option key={optionYear} value={String(optionYear)}>
                  {String(optionYear)}
                </option>
              ))}
            </select>
          )}
        </FormField>
      </div>

      <p className="text-xs text-muted-foreground">
        {t('hint')}
        {selectedYear === progress.year
          ? ` ${t('hintCount', { count: progress.finished, year: String(progress.year) })}`
          : null}
      </p>

      {serverErrors.length > 0 ? (
        <Notice tone="error">
          <p>{getErrorMessage({ errors: serverErrors })}</p>
        </Notice>
      ) : null}

      <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
        {hasGoalForSelectedYear ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onRemoveGoal(selectedYear)}
            className={cn(
              'mr-auto cursor-pointer text-sm text-destructive underline underline-offset-4 transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60',
              FOCUS_CLASS,
            )}
          >
            {pendingAction === 'remove' ? t('removing') : t('remove')}
          </button>
        ) : null}
        <Button type="button" variant="outline" onClick={onCancel} disabled={isBusy}>
          {t('cancel')}
        </Button>
        <Button type="submit" disabled={isBusy}>
          {pendingAction === 'save' ? t('saving') : t('save')}
        </Button>
      </div>

      <div className="mt-1 border-t border-border pt-3">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void onDisableGoals()}
          className={cn(
            'cursor-pointer text-xs text-muted-foreground underline underline-offset-2 transition-[opacity,background-color,color] duration-150 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60',
            FOCUS_CLASS,
          )}
        >
          {pendingAction === 'disable' ? t('disabling') : t('disable')}
        </button>
      </div>
    </form>
  );
}
