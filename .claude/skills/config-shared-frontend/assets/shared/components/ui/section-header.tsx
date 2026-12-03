import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/class-name.util';

type SectionHeaderProps = {
  badge?: ReactNode;
  title: string;
  subtitle?: string;
  aside?: ReactNode;
  divider?: boolean;
  className?: string;
  dividerClassName?: string;
  contentClassName?: string;
  titleClassName?: string;
  subtitleClassName?: string;
};

export function SectionHeader({
  badge,
  title,
  subtitle,
  aside,
  divider = false,
  className,
  dividerClassName,
  contentClassName,
  titleClassName,
  subtitleClassName,
}: SectionHeaderProps) {
  return (
    <div className={cn('space-y-4', className)}>
      {divider ? <div className={cn('h-px w-full bg-border/70', dividerClassName)} aria-hidden="true" /> : null}

      <header className="space-y-2">
        {badge ? <div className="overline-label text-muted-foreground">{badge}</div> : null}

        <div
          className={cn(
            aside ? 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between' : 'space-y-1',
            contentClassName,
          )}
        >
          <div className="flex flex-col space-y-1">
            <h2 className={cn('w-fit self-start text-2xl text-foreground', titleClassName)}>{title}</h2>

            {subtitle ? <p className={cn('text-sm text-muted-foreground', subtitleClassName)}>{subtitle}</p> : null}
          </div>

          {aside ? <div className="shrink-0">{aside}</div> : null}
        </div>
      </header>
    </div>
  );
}
