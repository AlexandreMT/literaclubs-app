import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader } from '@/shared/components/ui/card';
import { cn } from '@/shared/lib/class-name.util';

type MetricCardProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  value: ReactNode;
  icon?: ReactNode;
  iconColorClassName?: string;
  className?: string;
  headerClassName?: string;
  contentClassName?: string;
  titleClassName?: string;
  subtitleClassName?: string;
  valueClassName?: string;
  iconContainerClassName?: string;
};

export function MetricCard({
  title,
  subtitle,
  value,
  icon,
  iconColorClassName,
  className,
  headerClassName,
  contentClassName,
  titleClassName,
  subtitleClassName,
  valueClassName,
  iconContainerClassName,
}: MetricCardProps) {
  return (
    <Card className={cn('relative overflow-hidden', className)}>
      <CardHeader className={cn('relative space-y-0 pb-0.5', headerClassName)}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <p className={cn('overline-label truncate text-muted-foreground', titleClassName)}>{title}</p>
            {subtitle ? (
              <p className={cn('truncate text-xs leading-snug text-muted-foreground', subtitleClassName)}>{subtitle}</p>
            ) : null}
          </div>

          {icon ? (
            <span
              className={cn(
                'shrink-0 rounded-sm border border-border bg-muted/40 p-3 text-muted-foreground [&_svg]:size-7',
                iconColorClassName,
                iconContainerClassName,
              )}
            >
              {icon}
            </span>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className={cn('relative -mt-3', contentClassName)}>
        <p className={cn('font-display text-2xl font-semibold text-foreground md:text-3xl', valueClassName)}>{value}</p>
      </CardContent>
    </Card>
  );
}
