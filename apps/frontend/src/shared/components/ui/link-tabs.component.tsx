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
    <nav aria-label={ariaLabel} className={cn('flex h-10 w-full items-center rounded-md bg-muted p-1', className)}>
      {items.map(({ href, label }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex h-full flex-1 items-center justify-center whitespace-nowrap rounded-sm px-3 text-sm font-medium text-muted-foreground transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active && 'bg-card text-foreground shadow-sm',
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
