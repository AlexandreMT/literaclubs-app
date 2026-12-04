'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cva } from 'class-variance-authority';
import { cn } from '@/shared/lib/class-name.util';

export type LinkTabItem = { href: string; label: ReactNode };

const navVariants = cva('flex border-b', {
  variants: {
    // `stretched`: tabs share the width of a card (sign-in). `inline`: the guide's `.lc-tabs`, each tab as wide as its label.
    variant: { stretched: '-mx-6 px-4', inline: 'flex-wrap gap-2' },
  },
  defaultVariants: { variant: 'stretched' },
});

const tabVariants = cva(
  '-mb-px border-b-2 border-transparent text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
  {
    variants: {
      variant: {
        stretched: 'flex-1 py-3.5 text-center font-medium',
        inline: 'inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-2',
      },
    },
    defaultVariants: { variant: 'stretched' },
  },
);

type LinkTabsProps = {
  items: LinkTabItem[];
  ariaLabel: string;
  variant?: 'stretched' | 'inline';
  /** The tab to mark as current; by default the one whose href is the current path. */
  currentHref?: string;
  /** Marked when no `currentHref` is given and the current path is none of the tabs (a page below one of them). */
  fallbackHref?: string;
  className?: string;
};

export function LinkTabs({ items, ariaLabel, variant, currentHref, fallbackHref, className }: LinkTabsProps) {
  const pathname = usePathname();
  const current = currentHref ?? (items.some((item) => item.href === pathname) ? pathname : fallbackHref);

  return (
    <nav aria-label={ariaLabel} className={cn(navVariants({ variant }), className)}>
      {items.map(({ href, label }) => {
        const active = current === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(tabVariants({ variant }), active && 'border-accent text-foreground')}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
