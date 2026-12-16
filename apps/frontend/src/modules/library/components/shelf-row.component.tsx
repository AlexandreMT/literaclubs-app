import type { ReactNode } from 'react';
import Link from 'next/link';
import { useFormatter } from 'next-intl';
import type { LibraryBookCardDTO } from '@literaclubs/library';
import { FOCUS_CLASS } from '@/shared/template';
import { bookPageHref } from '../data/library-display.util';
import { BookCover } from '@/shared/components/ui/book-cover.component';

export type ShelfRowProps = {
  card: LibraryBookCardDTO;
  href?: string;
  meta?: ReactNode;
  actions?: ReactNode;
  menu?: ReactNode;
};

/** Compact book row (`.ex-row` in `a-prateleiras.html`) for shelf lists. */
export function ShelfRow({ card, href: customHref, meta, actions, menu }: ShelfRowProps) {
  const format = useFormatter();
  const href = customHref ?? bookPageHref(card.bookId);

  return (
    <div className="flex items-center gap-3.5 border-b border-border py-3.5">
      <Link href={href} tabIndex={-1} aria-hidden="true" className={`shrink-0 ${FOCUS_CLASS}`}>
        <BookCover title={card.title} authors={card.authors} coverUrl={card.coverUrl} size="sm" />
      </Link>
      <div className="min-w-0 flex-1">
        <h3 className="text-base leading-[1.3] tracking-[-0.01em]">
          <Link href={href} className={`transition-colors duration-150 hover:text-primary ${FOCUS_CLASS}`}>
            {card.title}
          </Link>
        </h3>
        {card.authors.length > 0 ? (
          <p className="mt-0.5 text-sm text-muted-foreground">{format.list(card.authors)}</p>
        ) : null}
        {meta ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">{meta}</div>
        ) : null}
      </div>
      {actions || menu ? (
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          {menu}
        </div>
      ) : null}
    </div>
  );
}
