'use client';

import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import type { DisplayedShelf } from '@literaclubs/library';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { libraryBooksHref, totalBooksCount } from '../data/library-display.util';

export type ShelfChipsProps = {
  counts: Record<DisplayedShelf, number>;
  view: 'grid' | 'list';
  shelf?: `${DisplayedShelf}`;
  year?: number;
};

const SHELF_ORDER: readonly `${DisplayedShelf}`[] = [
  'reading',
  'to_read',
  'finished',
  'wishlist',
  'paused',
  'abandoned',
];

const CHIP_BASE_CLASS = `inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-sm border px-3 py-1.5 text-sm transition-colors duration-150 ${FOCUS_CLASS}`;

/** Shelf filter chips (`.t-chips` in `reading/todos-os-livros.html`) linking via URL. */
export function ShelfChips({ counts, view, shelf, year }: ShelfChipsProps) {
  const t = useTranslations('library.books.chips');
  const tShelves = useTranslations('library.shelves.names');
  const format = useFormatter();

  const total = totalBooksCount(counts);
  const allActive = year === undefined && shelf === undefined;

  return (
    <nav className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label={t('navLabel')}>
      <Link
        href={libraryBooksHref({ view })}
        aria-current={allActive ? 'page' : undefined}
        className={cn(
          CHIP_BASE_CLASS,
          allActive ? 'border-primary text-foreground' : 'border-border text-muted-foreground hover:text-foreground',
        )}
      >
        {t('all')} <span className="text-muted-foreground tabular-nums">{format.number(total)}</span>
      </Link>
      {SHELF_ORDER.map((item) => {
        const active = year !== undefined ? item === 'finished' : shelf === item;
        return (
          <Link
            key={item}
            href={libraryBooksHref({ shelf: item, view })}
            aria-current={active ? 'page' : undefined}
            className={cn(
              CHIP_BASE_CLASS,
              active ? 'border-primary text-foreground' : 'border-border text-muted-foreground hover:text-foreground',
            )}
          >
            {tShelves(item)} <span className="text-muted-foreground tabular-nums">{format.number(counts[item])}</span>
          </Link>
        );
      })}
    </nav>
  );
}
