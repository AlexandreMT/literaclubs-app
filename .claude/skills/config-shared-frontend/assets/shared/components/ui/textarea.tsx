import * as React from 'react';
import { cn } from '@/shared/lib/class-name.util';
import { fieldClassName } from '@/shared/components/ui/input';

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(({ className, ...props }, ref) => {
  return <textarea className={cn(fieldClassName, 'min-h-24 resize-y', className)} ref={ref} {...props} />;
});
Textarea.displayName = 'Textarea';

export { Textarea };
