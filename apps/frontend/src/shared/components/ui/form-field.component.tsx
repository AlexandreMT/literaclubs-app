import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/class-name.util';
import { FormErrorMessage } from './form-error-message';
import { Label } from './label';

export type FormFieldControlProps = {
  id: string;
  'aria-invalid': boolean;
  'aria-describedby'?: string;
};

type FormFieldProps = {
  id: string;
  label: ReactNode;
  labelAction?: ReactNode;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: (control: FormFieldControlProps) => ReactNode;
};

export function FormField({ id, label, labelAction, hint, error, className, children }: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {labelAction}
      </div>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': describedBy })}
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <FormErrorMessage>
          <span id={errorId}>{error}</span>
        </FormErrorMessage>
      ) : null}
    </div>
  );
}
