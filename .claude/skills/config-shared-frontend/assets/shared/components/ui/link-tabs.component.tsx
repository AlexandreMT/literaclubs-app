'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/shared/lib/class-name.util';

export type LinkTabItem = { href: string; label: ReactNode };

type LinkTabsProps = {
  items: LinkTabItem[];
  ariaLabel: string;
  className?: string;
};

export function LinkTabs({ items, ariaLabel, className }: LinkTabsProps) {
  const pathname = usePathname();

  return (
    <nav aria-label={ariaLabel} className={cn('-mx-6 flex border-b px-4', className)}>
      {items.map(({ href, label }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              '-mb-px flex-1 border-b-2 border-transparent py-3.5 text-center text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
              active && 'border-accent text-foreground',
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
