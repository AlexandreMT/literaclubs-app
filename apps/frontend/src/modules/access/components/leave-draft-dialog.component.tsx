'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/components/ui/dialog';

type LeaveDraftDialogProps = {
  open: boolean;
  /** What is lost, said by the page: the role draft or the club moderator defaults. */
  title: string;
  description: string;
  onLeave(): void;
  onStay(): void;
};

/** "Sair com rascunho não aplicado" (state sheet): leaving loses the changes; closing the dialog stays. */
export function LeaveDraftDialog({ open, title, description, onLeave, onStay }: LeaveDraftDialogProps) {
  const t = useTranslations('access.leave');

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onStay())}>
      <DialogContent role="alertdialog" className="max-w-lg">
        <DialogTitle className="text-xl">{title}</DialogTitle>
        <DialogDescription className="mt-2">{description}</DialogDescription>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onLeave}>
            {t('leave')}
          </Button>
          <Button onClick={onStay} autoFocus>
            {t('stay')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
