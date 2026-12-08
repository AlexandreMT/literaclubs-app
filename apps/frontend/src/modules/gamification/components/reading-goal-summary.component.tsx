'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReadingGoalProgressDTO } from '@literaclubs/gamification';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { ReadingGoalDialog } from './reading-goal-dialog.component';

export type ReadingGoalSummaryProps = {
  progress: ReadingGoalProgressDTO;
  variant: 'shelves' | 'books';
};

function percentOf(finished: number, target: number): number {
  if (target <= 0) return 0;
  if (finished >= target) return 100;
  return Math.min(99, Math.max(0, Math.round((finished / target) * 100)));
}

/**
 * Yearly reading goal line (`a-prateleiras.html`, `todos-os-livros.html`, and states 15 & 17):
 * renders the shelves count + action/progress bar on `/library`, or the compact `"Meta: N de M"` line on `/library/books`.
 */
export function ReadingGoalSummary({ progress, variant }: ReadingGoalSummaryProps) {
  const t = useTranslations('goals');
  const format = useFormatter();
  const [dialogOpen, setDialogOpen] = useState(false);

  if (variant === 'books') {
    if (!progress.enabled || progress.target === undefined) {
      return null;
    }
    const target = progress.target;
    const percent = percentOf(progress.finished, target);
    const filled = Math.min(progress.finished, target);

    return (
      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <span>
          {t.rich(progress.reached ? 'books.reached' : 'books.progress', {
            finished: format.number(progress.finished),
            target: format.number(target),
            strong: (chunks) => <strong className="font-semibold text-foreground">{chunks}</strong>,
          })}
        </span>
        <GoalProgressBar value={filled} max={target} percent={percent} label={t('progressBarLabel')} />
      </div>
    );
  }

  if (!progress.enabled) {
    return (
      <p className="text-sm text-muted-foreground">
        {t('shelves.count', { count: progress.finished, year: String(progress.year) })}
      </p>
    );
  }

  if (progress.target === undefined) {
    return (
      <>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span>{t('shelves.count', { count: progress.finished, year: String(progress.year) })}</span>
          <button
            type="button"
            onClick={() => setDialogOpen(true)}
            className={cn(
              'cursor-pointer text-sm text-primary underline underline-offset-2 transition-[opacity,background-color,color] duration-150 hover:opacity-90',
              FOCUS_CLASS,
            )}
          >
            {t('shelves.setGoal')}
          </button>
        </div>
        <ReadingGoalDialog progress={progress} open={dialogOpen} onOpenChange={setDialogOpen} />
      </>
    );
  }

  const target = progress.target;
  const percent = percentOf(progress.finished, target);
  const filled = Math.min(progress.finished, target);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <span>
          {t.rich(progress.reached ? 'shelves.reached' : 'shelves.progress', {
            year: String(progress.year),
            finished: format.number(progress.finished),
            target,
            strong: (chunks) => <strong className="font-semibold text-foreground">{chunks}</strong>,
          })}
        </span>
        <GoalProgressBar value={filled} max={target} percent={percent} label={t('progressBarLabel')} />
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className={cn(
            'cursor-pointer text-xs text-primary underline underline-offset-2 transition-[opacity,background-color,color] duration-150 hover:opacity-90',
            FOCUS_CLASS,
          )}
        >
          {t('shelves.editGoal')}
        </button>
      </div>
      <ReadingGoalDialog progress={progress} open={dialogOpen} onOpenChange={setDialogOpen} />
    </>
  );
}

function GoalProgressBar({
  value,
  max,
  percent,
  label,
}: {
  value: number;
  max: number;
  percent: number;
  label: string;
}) {
  return (
    <div
      className="h-1 w-32 shrink-0 overflow-hidden rounded-full bg-muted"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
    >
      <span className="block h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
    </div>
  );
}
