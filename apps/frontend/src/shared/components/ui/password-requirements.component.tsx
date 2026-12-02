'use client';

import { Check, Circle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { StrongPassword } from '@literaclubs/shared';
import { cn } from '@/shared/lib/class-name.util';

type PasswordRequirementsProps = {
  value: string;
  id?: string;
  className?: string;
};

export function PasswordRequirements({ value, id, className }: PasswordRequirementsProps) {
  const t = useTranslations();

  return (
    <ul id={id} className={cn('space-y-1', className)}>
      {StrongPassword.checkRequirements(value).map(({ requirement, met }) => (
        <li
          key={requirement}
          className={cn('flex items-center gap-2 text-xs', met ? 'text-foreground' : 'text-muted-foreground')}
        >
          {met ? (
            <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          ) : (
            <Circle className="h-3.5 w-3.5" aria-hidden="true" />
          )}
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
