import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/shared/lib/class-name.util';

const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-sm text-sm font-medium transition-[opacity,background-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:opacity-90',
        cta: 'bg-accent text-ink hover:opacity-90',
        destructive: 'bg-destructive text-destructive-foreground hover:opacity-90',
        secondary: 'bg-secondary text-secondary-foreground hover:opacity-90',
        outline: 'border border-input bg-transparent hover:bg-muted disabled:bg-transparent',
        overlay: 'border border-border bg-card text-foreground hover:bg-muted',
        destructiveOutline:
          'border border-destructive/45 bg-transparent text-destructive hover:bg-muted disabled:bg-transparent',
        ghost: 'hover:bg-muted disabled:bg-transparent',
        link: 'text-primary underline underline-offset-4 hover:opacity-90',
        onDark:
          'border border-background/40 bg-transparent text-background hover:bg-background/10 disabled:bg-transparent',
      },
      size: {
        sm: 'px-3 py-1.5 text-xs',
        default: 'px-4 py-2',
        tall: 'px-4 py-2.5',
        lg: 'px-6 py-3 text-base',
        block: 'w-full px-4 py-3',
        icon: 'size-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
