import type { ReactNode } from 'react';
import { CircleAlert, Clock, Info, type LucideIcon } from 'lucide-react';
import { cva } from 'class-variance-authority';
import { cn } from '@/shared/lib/class-name.util';

const noticeVariants = cva(
  'flex gap-3 rounded-sm border px-4 py-3.5 text-sm leading-[1.45] [&_p+p]:mt-1 [&_p+p]:text-muted-foreground',
  {
    variants: {
      tone: {
        default: 'border-border bg-card text-foreground',
        error: 'notice-error text-foreground',
        wait: 'border-border bg-card border-l-2 border-l-accent',
      },
    },
    defaultVariants: { tone: 'default' },
  },
);

const toneIcon: Record<NoticeTone, { icon: LucideIcon; className: string }> = {
  default: { icon: Info, className: 'text-primary' },
  error: { icon: CircleAlert, className: 'text-destructive' },
  wait: { icon: Clock, className: 'text-ink' },
};

export type NoticeTone = 'default' | 'error' | 'wait';

export type NoticeProps = {
  tone?: NoticeTone;
  icon?: LucideIcon;
  className?: string;
  children: ReactNode;
};

export function Notice({ tone = 'default', icon, className, children }: NoticeProps) {
  const fallback = toneIcon[tone];
  const Icon = icon ?? fallback.icon;
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn(noticeVariants({ tone }), className)}>
      <Icon className={cn('mt-0.5 size-[1.125rem] shrink-0', fallback.className)} aria-hidden />
      <div>{children}</div>
    </div>
  );
}
