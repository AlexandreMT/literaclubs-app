'use client';

import { useEffect, useId, useState } from 'react';
import { Globe, Lock, Plus } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { BookPageQuoteDTO, BookPageReadingDTO } from '@literaclubs/library';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/class-name.util';
import { QuoteForm } from './quote-form.component';
import { QuoteMenu } from './quote-menu.component';

export type QuotesBlockProps = {
  bookId: string;
  quotes: readonly BookPageQuoteDTO[];
  readings?: readonly BookPageReadingDTO[];
  selectedReading?: BookPageReadingDTO | null;
};

/**
 * Book quotes card (`a-livro.html` + states 4, 5 & 8 of `reading/a-estados.html`):
 * always remains mounted even when empty, opens new quote creation at the top of the block,
 * renders spelled-out reading ordinals, and supports inline edit, visibility toggle, and undoable delete.
 */
export function QuotesBlock({ bookId, quotes, readings = [], selectedReading }: QuotesBlockProps) {
  const t = useTranslations('library.quotes');
  const tBook = useTranslations('library.book');
  const format = useFormatter();
  const headingId = useId();

  const [trackedBookId, setTrackedBookId] = useState(bookId);
  const [isCreating, setIsCreating] = useState(false);
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);

  if (trackedBookId !== bookId) {
    setTrackedBookId(bookId);
    setIsCreating(false);
    setEditingQuoteId(null);
  }

  if (editingQuoteId !== null && !quotes.some((quote) => quote.quoteId === editingQuoteId)) {
    setEditingQuoteId(null);
  }

  // Next keeps pages mounted inside a hidden <Activity>; exit create/edit forms when leaving the page.
  useEffect(
    () => () => {
      setIsCreating(false);
      setEditingQuoteId(null);
    },
    [],
  );

  const openCreate = () => {
    setEditingQuoteId(null);
    setIsCreating(true);
  };

  const openEdit = (quoteId: string) => {
    setIsCreating(false);
    setEditingQuoteId(quoteId);
  };

  const hasMultipleReadings = readings.length > 1;
  const isFormOpen = isCreating || editingQuoteId !== null;

  return (
    <section className={cn('surface-paper rounded-sm p-5', isFormOpen && 'section-open')} aria-labelledby={headingId}>
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h2 id={headingId} className="text-lg">
          {t('title')}
          {quotes.length > 0 ? (
            <span className="ml-1.5 font-sans text-sm font-normal tracking-normal text-muted-foreground">
              {hasMultipleReadings
                ? t('countAllReadings', { count: format.number(quotes.length) })
                : t('count', { count: format.number(quotes.length) })}
            </span>
          ) : null}
        </h2>

        {quotes.length > 0 && !isCreating ? (
          <Button type="button" variant="outline" size="sm" onClick={openCreate}>
            <Plus className="size-3.5 shrink-0" aria-hidden />
            {t('newQuote')}
          </Button>
        ) : null}
      </div>

      <div className="mt-3">
        {isCreating ? (
          <div className={cn(quotes.length > 0 && 'pb-3.5')}>
            <QuoteForm
              mode="create"
              bookId={bookId}
              readingId={selectedReading?.readingId}
              totalPages={selectedReading?.totalPages}
              onCancel={() => setIsCreating(false)}
              onSaved={() => setIsCreating(false)}
            />
          </div>
        ) : null}

        {quotes.length === 0 && !isCreating ? (
          <div className="flex flex-wrap items-center gap-4">
            <p className="min-w-48 flex-1 text-sm text-muted-foreground">{t('empty')}</p>
            <Button type="button" variant="outline" size="sm" onClick={openCreate}>
              {t('newQuote')}
            </Button>
          </div>
        ) : null}

        {quotes.map((quote, index) => {
          const isFirstItem = index === 0 && !isCreating;
          const quoteReading = quote.readingId
            ? readings.find((reading) => reading.readingId === quote.readingId)
            : undefined;
          const formattedPage = format.number(quote.page);
          const metaText =
            quote.readingNumber !== undefined
              ? t('pageWithReading', {
                  page: formattedPage,
                  readingName: tBook('readingName', { number: quote.readingNumber }),
                })
              : t('page', { page: formattedPage });

          if (editingQuoteId === quote.quoteId) {
            return (
              <div
                key={quote.quoteId}
                className={cn(!isFirstItem && 'border-t border-border pt-3.5', index < quotes.length - 1 && 'pb-3.5')}
              >
                <QuoteForm
                  key={quote.quoteId}
                  mode="edit"
                  quote={quote}
                  totalPages={quoteReading?.totalPages}
                  onCancel={() => setEditingQuoteId(null)}
                  onSaved={() => setEditingQuoteId(null)}
                />
              </div>
            );
          }

          return (
            <figure
              key={quote.quoteId}
              className={cn(
                'm-0',
                isFirstItem ? 'pb-3.5' : 'border-t border-border py-3.5',
                index === quotes.length - 1 && 'pb-0',
              )}
            >
              <p className="m-0 font-display text-base leading-[1.55] italic before:content-['\201C'] after:content-['\201D']">
                {quote.text}
              </p>
              <footer className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span>{metaText}</span>
                <span className="inline-flex items-center gap-1">
                  {quote.visibility === 'public' ? (
                    <>
                      <Globe className="size-3.5 shrink-0" aria-hidden />
                      <span>{t('visibility.public')}</span>
                    </>
                  ) : (
                    <>
                      <Lock className="size-3.5 shrink-0" aria-hidden />
                      <span>{t('visibility.private')}</span>
                    </>
                  )}
                </span>
                <QuoteMenu quote={quote} onEdit={() => openEdit(quote.quoteId)} />
              </footer>
            </figure>
          );
        })}
      </div>
    </section>
  );
}
