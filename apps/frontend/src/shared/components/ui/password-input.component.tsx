'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/class-name.util';
import { Input, type InputProps } from './input';

export type PasswordInputProps = Omit<InputProps, 'type'>;

const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(({ className, ...props }, ref) => {
  const t = useTranslations();
  const [visible, setVisible] = React.useState(false);

  return (
    <div className="relative">
      <Input ref={ref} type={visible ? 'text' : 'password'} className={cn('pr-[4.75rem]', className)} {...props} />
      <button
        type="button"
        aria-pressed={visible}
        aria-label={t(visible ? 'components.passwordInput.hide' : 'components.passwordInput.show')}
        onClick={() => setVisible((current) => !current)}
        disabled={props.disabled}
        className="absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer rounded-sm px-2 py-1 text-xs font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
      >
        {t(visible ? 'components.passwordInput.hideText' : 'components.passwordInput.showText')}
      </button>
    </div>
  );
});
PasswordInput.displayName = 'PasswordInput';

export { PasswordInput };
