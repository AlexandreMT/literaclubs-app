'use client';

import { useTranslations } from 'next-intl';
import { StrongPassword } from '@literaclubs/shared';
import { cn } from '@/shared/lib/class-name.util';

type PasswordRequirementsProps = {
  value: string;
  id?: string;
  invalid?: boolean;
  className?: string;
};

export function PasswordRequirements({ value, id, invalid = false, className }: PasswordRequirementsProps) {
  const t = useTranslations();

  return (
    <ul id={id} className={cn('mt-2 grid gap-1 text-xs', className)}>
      {StrongPassword.checkRequirements(value).map(({ requirement, met }) => (
        <li
          key={requirement}
          className={cn(
            'flex items-center gap-1.5',
            met ? 'text-foreground' : invalid ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              'flex size-3.5 shrink-0 items-center justify-center rounded-full border text-[0.5rem] leading-none',
              met
                ? 'border-primary bg-primary text-primary-foreground'
                : cn('bg-card', invalid ? 'border-destructive' : 'border-input'),
            )}
          >
            {met ? '✓' : null}
          </span>
          <span>
            {t(`components.passwordRequirements.${requirement}`, { min: StrongPassword.MIN_LENGTH })}
            <span className="sr-only">
              {': '}
              {t(met ? 'components.passwordRequirements.met' : 'components.passwordRequirements.unmet')}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
