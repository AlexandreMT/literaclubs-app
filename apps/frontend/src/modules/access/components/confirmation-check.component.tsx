'use client';

import { useId, type ReactNode } from 'react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { cn } from '@/shared/lib/class-name.util';

type ConfirmationCheckProps = {
  checked: boolean;
  onCheckedChange(checked: boolean): void;
  /** `wine` (the mockup's `ack--wine`) for a sensitive gain; `destructive` (`ack`) when someone loses one. */
  tone?: 'wine' | 'destructive';
  disabled?: boolean;
  className?: string;
  children: ReactNode;
};

/** The acknowledgement box (`.ack` in the mockup): the whole box is the label of its checkbox. */
export function ConfirmationCheck({
  checked,
  onCheckedChange,
  tone = 'wine',
  disabled,
  className,
  children,
}: ConfirmationCheckProps) {
  // Not a fixed id: Next keeps a page left behind mounted (hidden) next to the one shown.
  const id = useId();

  return (
    <label
      htmlFor={id}
      className={cn(
        'flex items-start gap-2.5 rounded-sm border px-4 py-3.5 text-sm leading-[1.45]',
        disabled ? 'cursor-not-allowed' : 'cursor-pointer',
        tone === 'wine' ? 'border-wine/35 bg-wine/5' : 'border-destructive/40 bg-destructive/5',
        className,
      )}
    >
      <Checkbox
        id={id}
        tone={tone}
        className="mt-0.5"
        checked={checked}
        disabled={disabled}
        onCheckedChange={(state) => onCheckedChange(state === true)}
      />
      <span>{children}</span>
    </label>
  );
}
