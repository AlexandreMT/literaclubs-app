'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MoreHorizontal } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { BookPageQuoteDTO } from '@literaclubs/library';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage } from '@/shared/i18n';
import { deleteQuoteAction, restoreQuoteAction, updateQuoteAction } from '../data/library.actions';
import type { VisibilityValue } from '../data/quote.schema';

export type QuoteMenuProps = {
  quote: BookPageQuoteDTO;
  onEdit: () => void;
};

function showQuoteDeletedToast(options: {
  message: string;
  undoLabel: string;
  quoteId: string;
  onRestored: () => void;
}): void {
  let pending = false;

  toast(options.message, {
    action: {
      label: options.undoLabel,
      onClick: () => {
        if (pending) return;
        pending = true;

        void restoreQuoteAction(options.quoteId)
          .catch(() => null)
          .then((result) => {
            if (result === null || !result.ok) {
              pending = false;
              toast.error(
                getErrorMessage(result === null ? { errors: [DEFAULT_API_ERROR] } : { errors: result.errors }),
              );
              return;
            }
            options.onRestored();
          });
      },
    },
  });
}

/**
 * Quote "⋯" action menu (state 5 of `reading/a-estados.html`):
 * offers inline edit, quick visibility toggle, and direct delete (no dialog) with a `"Desfazer"` toast
 * wired to `restoreQuoteAction`.
 */
export function QuoteMenu({ quote, onEdit }: QuoteMenuProps) {
  const t = useTranslations('library.quotes.menu');
  const tQuotes = useTranslations('library.quotes');
  const tToast = useTranslations('library.toast');
  const format = useFormatter();
  const router = useRouter();

  const [menuOpen, setMenuOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);

  const pendingRef = useRef(false);
  const requestSeqRef = useRef(0);

  // Next keeps pages mounted inside a hidden <Activity>; close menu and ignore stale responses on hide.
  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      pendingRef.current = false;
      setIsPending(false);
      setMenuOpen(false);
    },
    [],
  );

  const handleToggleVisibility = async () => {
    if (pendingRef.current) return;
    const nextVisibility: VisibilityValue = quote.visibility === 'public' ? 'private' : 'public';

    const seq = ++requestSeqRef.current;
    pendingRef.current = true;
    setIsPending(true);

    const result = await Promise.resolve(updateQuoteAction(quote.quoteId, { visibility: nextVisibility })).catch(
      () => null,
    );
    if (seq !== requestSeqRef.current) return;

    pendingRef.current = false;
    setIsPending(false);

    if (result === null || !result.ok) {
      toast.error(getErrorMessage(result === null ? { errors: [DEFAULT_API_ERROR] } : { errors: result.errors }));
      return;
    }

    router.refresh();
  };

  const handleDelete = async () => {
    if (pendingRef.current) return;

    const seq = ++requestSeqRef.current;
    pendingRef.current = true;
    setIsPending(true);

    const result = await Promise.resolve(deleteQuoteAction(quote.quoteId)).catch(() => null);
    if (seq !== requestSeqRef.current) return;

    pendingRef.current = false;
    setIsPending(false);

    if (result === null || !result.ok) {
      toast.error(getErrorMessage(result === null ? { errors: [DEFAULT_API_ERROR] } : { errors: result.errors }));
      return;
    }

    router.refresh();
    showQuoteDeletedToast({
      message: tQuotes('deletedToast', { page: format.number(quote.page) }),
      undoLabel: tToast('undo'),
      quoteId: quote.quoteId,
      onRestored: () => router.refresh(),
    });
  };

  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={isPending}
          aria-label={t('triggerLabel', { page: format.number(quote.page) })}
          className="ml-auto size-7 text-muted-foreground hover:text-foreground"
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuItem disabled={isPending} onSelect={onEdit}>
          {t('edit')}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isPending} onSelect={() => void handleToggleVisibility()}>
          {quote.visibility === 'public' ? t('makePrivate') : t('makePublic')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" disabled={isPending} onSelect={() => void handleDelete()}>
          {t('delete')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
