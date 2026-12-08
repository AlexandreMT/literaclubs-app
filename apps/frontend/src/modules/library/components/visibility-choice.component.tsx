'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import type { VisibilityValue } from '../data/quote.schema';

export type VisibilityChoiceProps = {
  value: VisibilityValue;
  onChange: (value: VisibilityValue) => void;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
};

const VISIBILITY_OPTIONS: readonly VisibilityValue[] = ['private', 'public'];

/**
 * Shared `"Quem vê"` segmented selector (`a-estados.html` state 4 + LC-56 copy):
 * lets the reader pick `"Só para você"` (`private`) or `"Público"` (`public`) and always states
 * `"Público: vai aparecer no seu perfil e no feed."`.
 */
export function VisibilityChoice({
  value,
  onChange,
  disabled = false,
  compact = false,
  className,
}: VisibilityChoiceProps) {
  const t = useTranslations('library.visibility');

  return (
    <fieldset className={cn('m-0 min-w-48 border-0 p-0', className)}>
      <legend className="overline-label p-0 text-muted-foreground">{t('label')}</legend>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {VISIBILITY_OPTIONS.map((option) => {
          const selected = value === option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onChange(option)}
              className={cn(
                'inline-flex cursor-pointer items-center rounded-sm border font-medium transition-[opacity,background-color,color] duration-150 disabled:cursor-not-allowed disabled:opacity-60',
                compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm',
                FOCUS_CLASS,
                selected
                  ? 'border-primary bg-primary text-primary-foreground hover:opacity-90'
                  : 'border-input bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {t(option)}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">{t('publicHint')}</p>
    </fieldset>
  );
}
