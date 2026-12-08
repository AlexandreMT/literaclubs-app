'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MoreHorizontal } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { DisplayedShelf, LibraryChangeDTO, ReadingStatus, Shelf } from '@literaclubs/library';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { getErrorMessage } from '@/shared/i18n';
import { changeStatusAction, moveToShelfAction, startReadingAction, type ActionResult } from '../data/library.actions';
import { localTodayIsoDate } from '../data/reading-date.util';
import { FinishReadingDialog } from './finish-reading-dialog.component';
import { RemoveBookDialog } from './remove-book-dialog.component';
import { showUndoToast } from './undo-toast';

export type BookMenuProps = {
  bookId: string;
  displayedShelf: `${DisplayedShelf}`;
  openReadingId?: string;
  title: string;
  readingsCount?: number;
  quotesCount?: number;
  onRemoved?: () => void;
};

type MenuActionItem =
  | { key: 'pause'; kind: 'status'; status: `${ReadingStatus}` }
  | { key: 'resume'; kind: 'status'; status: `${ReadingStatus}` }
  | { key: 'abandon'; kind: 'status'; status: `${ReadingStatus}` }
  | { key: 'startReading' | 'reread'; kind: 'start' }
  | { key: 'toRead'; kind: 'shelf'; shelf: `${Shelf}` }
  | { key: 'wishlist'; kind: 'shelf'; shelf: `${Shelf}` }
  | { key: 'finish'; kind: 'finish' };

const MENU_ITEMS_BY_SHELF: Record<`${DisplayedShelf}`, readonly MenuActionItem[]> = {
  reading: [
    { key: 'pause', kind: 'status', status: 'paused' },
    { key: 'abandon', kind: 'status', status: 'abandoned' },
    { key: 'finish', kind: 'finish' },
  ],
  paused: [
    { key: 'resume', kind: 'status', status: 'reading' },
    { key: 'abandon', kind: 'status', status: 'abandoned' },
    { key: 'finish', kind: 'finish' },
  ],
  to_read: [
    { key: 'startReading', kind: 'start' },
    { key: 'wishlist', kind: 'shelf', shelf: 'wishlist' },
    { key: 'finish', kind: 'finish' },
  ],
  wishlist: [
    { key: 'startReading', kind: 'start' },
    { key: 'toRead', kind: 'shelf', shelf: 'to_read' },
    { key: 'finish', kind: 'finish' },
  ],
  finished: [
    { key: 'reread', kind: 'start' },
    { key: 'toRead', kind: 'shelf', shelf: 'to_read' },
    { key: 'wishlist', kind: 'shelf', shelf: 'wishlist' },
  ],
  abandoned: [
    { key: 'reread', kind: 'start' },
    { key: 'toRead', kind: 'shelf', shelf: 'to_read' },
    { key: 'wishlist', kind: 'shelf', shelf: 'wishlist' },
  ],
};

/**
 * Book "⋯" action menu (state 4 of `library/a-estados.html` and state 12 of `reading/estados-gerais.html`):
 * offers shelf/status transitions for `displayedShelf`, opens "Terminei" or removal confirmation,
 * and shows an undoable toast on every transition.
 */
export function BookMenu({
  bookId,
  displayedShelf,
  openReadingId,
  title,
  readingsCount,
  quotesCount,
  onRemoved,
}: BookMenuProps) {
  const t = useTranslations('library.menu');
  const tShelves = useTranslations('library.shelves.names');
  const tToast = useTranslations('library.toast');
  const router = useRouter();

  const [menuOpen, setMenuOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);

  const pendingRef = useRef(false);
  const requestSeqRef = useRef(0);

  // Next keeps pages mounted inside a hidden <Activity>; close menus/dialogs and ignore stale responses.
  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      pendingRef.current = false;
      setIsPending(false);
      setMenuOpen(false);
      setFinishOpen(false);
      setRemoveOpen(false);
    },
    [],
  );

  const runTransition = async (execute: () => Promise<ActionResult<LibraryChangeDTO>>) => {
    if (pendingRef.current) return;
    const seq = ++requestSeqRef.current;
    pendingRef.current = true;
    setIsPending(true);

    const result = await Promise.resolve(execute()).catch(() => null);
    if (seq !== requestSeqRef.current) return;

    pendingRef.current = false;
    setIsPending(false);

    if (result === null || !result.ok) {
      toast.error(getErrorMessage(result === null ? null : { errors: result.errors }));
      return;
    }

    showUndoToast({
      message: tToast('moved', { title, shelf: tShelves(result.data.displayedShelf) }),
      undoLabel: tToast('undo'),
      bookId: result.data.bookId,
      undo: result.data.undo,
      onUndone: () => router.refresh(),
    });
    router.refresh();
  };

  const handleSelect = (item: MenuActionItem) => {
    switch (item.kind) {
      case 'finish':
        setFinishOpen(true);
        return;
      case 'status':
        if (!openReadingId) {
          toast.error(getErrorMessage({ errors: ['READING_NOT_FOUND'] }));
          return;
        }
        void runTransition(() => changeStatusAction(openReadingId, { status: item.status }));
        return;
      case 'start':
        void runTransition(() => startReadingAction(bookId, { startedOn: localTodayIsoDate() }));
        return;
      case 'shelf':
        void runTransition(() => moveToShelfAction(bookId, item.shelf));
        return;
    }
  };

  const items = MENU_ITEMS_BY_SHELF[displayedShelf];

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isPending}
            aria-label={t('triggerLabel', { title })}
            className="text-muted-foreground hover:text-foreground"
          >
            <MoreHorizontal className="size-[1.125rem]" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuLabel>{t('moveToLabel')}</DropdownMenuLabel>
          {items.map((item) => (
            <DropdownMenuItem key={item.key} disabled={isPending} onSelect={() => handleSelect(item)}>
              {t(item.key)}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" disabled={isPending} onSelect={() => setRemoveOpen(true)}>
            {t('remove')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <FinishReadingDialog
        bookId={bookId}
        title={title}
        openReadingId={openReadingId}
        open={finishOpen}
        onOpenChange={setFinishOpen}
      />
      <RemoveBookDialog
        bookId={bookId}
        title={title}
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        readingsCount={readingsCount}
        quotesCount={quotesCount}
        onRemoved={onRemoved}
      />
    </>
  );
}
