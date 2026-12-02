import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/class-name.util';
import { FormErrorMessage } from './form-error-message';
import * as LabelPrimitive from '@radix-ui/react-label';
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
  labelVariant?: 'default' | 'overline';
  hideErrorText?: boolean;
  className?: string;
  children: (control: FormFieldControlProps) => ReactNode;
};

export function FormField({
  id,
  label,
  labelAction,
  hint,
  error,
  labelVariant = 'default',
  hideErrorText = false,
  className,
  children,
}: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error && !hideErrorText ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  const overline = labelVariant === 'overline';

  return (
    <div className={cn(overline ? 'space-y-0' : 'space-y-1.5', className)}>
      <div className={cn('flex items-center justify-between gap-2', overline && 'mb-3')}>
        {overline ? (
          <LabelPrimitive.Root htmlFor={id} className="overline-label leading-[1.2] text-muted-foreground">
            {label}
          </LabelPrimitive.Root>
        ) : (
          <Label htmlFor={id}>{label}</Label>
        )}
        {labelAction}
      </div>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': describedBy })}
      {hint ? (
        <p id={hintId} className={cn('text-xs text-muted-foreground', overline && 'mt-1.5')}>
          {hint}
        </p>
      ) : null}
      {error && !hideErrorText ? (
        <FormErrorMessage className={cn(overline && 'mt-1.5')}>
          <span id={errorId}>{error}</span>
        </FormErrorMessage>
      ) : null}
    </div>
  );
}
