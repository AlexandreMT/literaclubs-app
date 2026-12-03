import * as React from 'react';
import { cn } from '@/shared/lib/class-name.util';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const fieldClassName =
  'w-full rounded-sm border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-60';

const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type = 'text', ...props }, ref) => {
  return <input type={type} className={cn(fieldClassName, 'flex h-10', className)} ref={ref} {...props} />;
});
Input.displayName = 'Input';

export { Input };
