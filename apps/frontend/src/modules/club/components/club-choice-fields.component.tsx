'use client';

import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';

type ChoiceOption = { value: string; label: string };
type CardOption = ChoiceOption & { hint: string };

type FieldsetProps = {
  legend: ReactNode;
  error?: string;
  children: ReactNode;
};

function ChoiceFieldset({ legend, error, children }: FieldsetProps) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="overline-label p-0 text-muted-foreground">{legend}</legend>
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

export type ClubChoiceChipsProps = {
  /** Given to the first chip, so the field can take the focus. */
  id: string;
  legend: ReactNode;
  options: readonly ChoiceOption[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
};

/** One choice among a few short ones (`.ex-choices`): chips with `aria-pressed`, the chosen one ticked. */
export function ClubChoiceChips({ id, legend, options, value, onChange, error }: ClubChoiceChipsProps) {
  return (
    <ChoiceFieldset legend={legend} error={error}>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option, index) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              id={index === 0 ? id : undefined}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-sm border px-3 py-1.5 text-sm transition-[opacity,background-color,color] duration-150',
                FOCUS_CLASS,
                selected
                  ? 'choice-selected border-primary text-foreground'
                  : 'border-input bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {selected ? <Check className="size-3 text-primary" strokeWidth={3} aria-hidden /> : null}
              {option.label}
            </button>
          );
        })}
      </div>
    </ChoiceFieldset>
  );
}

export type ClubOptionCardsProps = {
  id: string;
  name: string;
  legend: ReactNode;
  options: readonly CardOption[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
};

/** One choice that needs a line of explanation (`.ex-options`): radio cards, the chosen one tinted. */
export function ClubOptionCards({ id, name, legend, options, value, onChange, error }: ClubOptionCardsProps) {
  return (
    <ChoiceFieldset legend={legend} error={error}>
      <div className="mt-2 grid gap-2">
        {options.map((option, index) => (
          <label
            key={option.value}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-sm border border-input bg-card px-3.5 py-3 text-sm transition-[opacity,background-color,color] duration-150',
              'has-checked:option-selected has-checked:border-primary',
            )}
          >
            <input
              id={index === 0 ? id : undefined}
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className={cn(
                'mt-0.5 size-4 shrink-0 cursor-pointer appearance-none rounded-full border border-muted-foreground bg-card checked:border-[5px] checked:border-primary',
                FOCUS_CLASS,
              )}
            />
            <span>
              <b className="block font-semibold text-foreground">{option.label}</b>
              <span className="mt-0.5 block text-xs text-muted-foreground">{option.hint}</span>
            </span>
          </label>
        ))}
      </div>
    </ChoiceFieldset>
  );
}
