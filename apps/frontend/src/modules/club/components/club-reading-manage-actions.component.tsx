'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ClubReadingState, ClubReadingViewDTO } from '@literaclubs/club';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/components/ui/dialog';
import { cn } from '@/shared/lib/class-name.util';
import { clubRoute } from '@/shared/routes.constant';
import { FOCUS_CLASS } from '@/shared/template';
import { concludeReadingAction, removeReadingAction } from '../data/club-reading.actions';
import { useReadingDates } from '../hooks/use-reading-dates';
import { ClubReadingConfirmDialog } from './club-reading-confirm-dialog.component';
import { ClubReadingMaterialsEditor } from './club-reading-materials-editor.component';

export type ClubReadingManageActionsProps = {
  reading: ClubReadingViewDTO;
  /** "Trocar livro", composed in the app layer; `null` when the book can no longer change. */
  changeBook: ReactNode | null;
};

const ACTION_CLASS = cn(
  'cursor-pointer rounded-sm text-sm text-muted-foreground underline underline-offset-4 transition-[opacity,background-color,color] duration-150 hover:text-foreground',
  FOCUS_CLASS,
);

/**
 * The manager's row under the reading's title: "Trocar livro", "Materiais da leitura toda" (the sidebar's "Da
 * leitura toda", edited in a dialog), "Concluir leitura" (once the reading has started) and "Remover leitura" (only while no discussion has
 * passed), each final step behind a confirmation. Once the final discussion has passed,
 * the reminder "A discussão final foi em 17 de janeiro. Concluir leitura?" comes first.
 */
export function ClubReadingManageActions({ reading, changeBook }: ClubReadingManageActionsProps) {
  const t = useTranslations('club.reading.edit.manage');
  const router = useRouter();
  const dates = useReadingDates();
  const [dialog, setDialog] = useState<'materials' | 'conclude' | 'remove' | null>(null);
  const state: `${ClubReadingState}` = reading.state;
  const { clubSlug, slug } = reading;
  const onOpenChange = (kind: 'materials' | 'conclude' | 'remove') => (open: boolean) => setDialog(open ? kind : null);

  // The page may stay mounted and hidden: leaving it closes whichever dialog was open.
  useEffect(() => () => setDialog(null), []);

  return (
    <div className="mt-3">
      {state === 'awaiting_conclusion' ? (
        <p className="mb-3 rounded-sm border border-l-2 border-l-accent bg-card px-4 py-3 text-sm">
          {t('reminder', { date: dates.day(reading.endsOn) })}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {changeBook}
        <button type="button" className={ACTION_CLASS} onClick={() => setDialog('materials')}>
          {t('wholeMaterials')}
        </button>
        {state === 'scheduled' ? null : (
          <button type="button" className={ACTION_CLASS} onClick={() => setDialog('conclude')}>
            {t('conclude')}
          </button>
        )}
        {reading.canRemove ? (
          <button type="button" className={ACTION_CLASS} onClick={() => setDialog('remove')}>
            {t('remove')}
          </button>
        ) : null}
      </div>

      <Dialog open={dialog === 'materials'} onOpenChange={onOpenChange('materials')}>
        <DialogContent placement="top" className="max-w-lg">
          <DialogTitle className="text-xl">{t('wholeMaterials')}</DialogTitle>
          <DialogDescription className="mt-2 mb-4">{t('wholeMaterialsDescription')}</DialogDescription>
          <ClubReadingMaterialsEditor
            clubSlug={clubSlug}
            readingSlug={slug}
            stageId={null}
            materials={reading.wholeReadingMaterials ?? []}
            label={t('wholeMaterials')}
          />
        </DialogContent>
      </Dialog>
      <ClubReadingConfirmDialog
        open={dialog === 'conclude'}
        onOpenChange={onOpenChange('conclude')}
        tone="default"
        title={t('concludeDialog.title')}
        description={t('concludeDialog.description')}
        confirmLabel={t('concludeDialog.confirm')}
        pendingLabel={t('concludeDialog.pending')}
        cancelLabel={t('cancel')}
        onConfirm={() => concludeReadingAction(clubSlug, slug)}
        onDone={() => router.refresh()}
      />
      {reading.canRemove ? (
        <ClubReadingConfirmDialog
          open={dialog === 'remove'}
          onOpenChange={onOpenChange('remove')}
          tone="destructive"
          title={t('removeDialog.title')}
          description={t('removeDialog.description')}
          confirmLabel={t('removeDialog.confirm')}
          pendingLabel={t('removeDialog.pending')}
          cancelLabel={t('cancel')}
          onConfirm={() => removeReadingAction(clubSlug, slug)}
          onDone={() => router.push(clubRoute(clubSlug))}
        />
      ) : null}
    </div>
  );
}
