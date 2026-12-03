import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/class-name.util';

type NavigationLinkCardProps = {
  href: string;
  title: string;
  description: string;
  icon: ReactNode;
  className?: string;
};

export function NavigationLinkCard({ href, title, description, icon, className }: NavigationLinkCardProps) {
  return (
    <Link
      href={href}
      className={cn(
        'surface-paper block h-full cursor-pointer rounded-sm p-6 text-card-foreground transition-transform duration-150',
        'hover:-translate-y-0.5',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        className,
      )}
    >
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
        <div className="flex size-14 items-center justify-center rounded-sm border border-border bg-background text-primary">
          {icon}
        </div>

        <div className="space-y-1.5">
          <h3 className="text-base">{title}</h3>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
    </Link>
  );
}
