'use client';

import type { ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import type { CatalogSearchRowDTO } from '@literaclubs/catalog';
import { cn } from '@/shared/lib/class-name.util';

export type CatalogResultRowProps = {
  row: CatalogSearchRowDTO;
  cover?: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  alignTop?: boolean;
};

/** One catalog or external search result row (state 2 of `reading/estados-gerais.html`). */
export function CatalogResultRow({ row, cover, meta, action, children, alignTop = false }: CatalogResultRowProps) {
  const t = useTranslations('catalog.search');
  const format = useFormatter();

  const subtitleParts = [
    row.authors.length > 0 ? format.list(row.authors) : null,
    row.year !== undefined ? String(row.year) : null,
    row.pageCount !== undefined ? t('pages', { count: row.pageCount }) : null,
  ].filter((part): part is string => part !== null);

  return (
    <div
      data-catalog-row=""
      className={cn(
        'flex gap-3 border-t border-border py-3 first:border-t-0',
        alignTop ? 'items-start' : 'items-center',
      )}
    >
      {cover}
      <div className="min-w-0 flex-1">
        <h3 className="text-base leading-[1.3] tracking-[-0.01em]">{row.title}</h3>
        {subtitleParts.length > 0 ? (
          <p className="mt-0.5 text-sm text-muted-foreground">{subtitleParts.join(' · ')}</p>
        ) : null}
        {meta ? (
          <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">{meta}</p>
        ) : null}
        {children}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
